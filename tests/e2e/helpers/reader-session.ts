import { randomUUID } from 'node:crypto';
import { createServerClient, type SetAllCookies } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { expect, test as base, type Response } from '@playwright/test';
import { getResponsiveAuthConfig, loginThroughAdminForm } from './responsive';

const local = process.env.RESPONSIVE_LOCAL_AUTH === '1';
const supplied = getResponsiveAuthConfig();
const loopback = (url: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);

interface ReaderSession {
    open: (path: string) => Promise<Response | null>;
    timedPath?: string;
}

// Use real cookies for an ordinary, per-test account. No admin login, external
// recipients, production credentials or shared user state in the CI matrix.
export const test = base.extend<{ reader: ReaderSession, timedReader: boolean }>({
    timedReader: [false, { option: true }],
    reader: async ({ context, baseURL, page, timedReader }, provide) => {
        if (!local) {
            test.skip(!!supplied.skipReason, supplied.skipReason ?? undefined);
            return provide({ open: path => loginThroughAdminForm(page, supplied.email!, supplied.password!, path) });
        }
        const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_KEY: service } = process.env;
        if (!baseURL || !url || !loopback(baseURL) || !loopback(url) || !anon || !service) {
            throw new Error('Disposable reader tests require a loopback app, local Supabase and both keys.');
        }
        const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
        const cookies = new Map<string, string>();
        const client = createServerClient(url, anon, { cookies: {
            getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
            setAll: (values: Parameters<SetAllCookies>[0]) => { for (const { name, value } of values) cookies.set(name, value); },
        } });
        const email = `reader-${randomUUID()}@example.invalid`;
        const password = `${randomUUID()}Aa1!`;
        const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        if (created.error || !created.data.user) throw created.error ?? new Error('Missing disposable user');
        const userId = created.data.user.id;
        let contentId: string | undefined;
        try {
            const onboarding = { 'app-tour': { version: 'v1', status: 'completed', updated_at: new Date().toISOString() } };
            await admin.from('profiles').update({ onboarding_state: onboarding }).eq('id', userId).select('id').single().throwOnError();
            const session = await client.auth.signInWithPassword({ email, password });
            expect(session.error).toBeNull();
            expect(session.data.user?.id).toBe(userId);
            await context.addCookies(Array.from(cookies, ([name, value]) => ({ name, value, url: baseURL, sameSite: 'Lax' as const })));
            if (timedReader) {
                contentId = randomUUID();
                const media = `/reader-fixture-${contentId}.wav`;
                await admin.from('content_item').insert({
                    id: contentId, type: 'book', status: 'verified', title: `Listening test ${contentId}`,
                    category: 'Productivity', author: 'Netflux', audio_url: media, duration_seconds: 120, narration_status: 'ready',
                    quick_mode_json: { hook: 'Listen', big_idea: 'Stay in place', key_takeaways: ['Follow on request'] },
                }).throwOnError();
                await admin.from('segment').insert(['First passage', 'Second passage'].map((title, index) => ({
                    id: randomUUID(), item_id: contentId, order_index: index, title,
                    start_time_sec: index === 0 ? 0 : 15, end_time_sec: index === 0 ? 15 : 120,
                    markdown_body: `${title} begins here. ` + 'Read and listen to the next idea without losing your place. '.repeat(40),
                }))).throwOnError();
                const data = silentWave();
                await page.route('**' + media, route => route.fulfill({ contentType: 'audio/wav', body: data }));
            }
            await provide({ open: path => page.goto(path), timedPath: contentId && '/read/' + contentId });
        } finally {
            try {
                await page.close();
            } finally {
                const deletion = await admin.auth.admin.deleteUser(userId);
                if (contentId) await admin.from('content_item').delete().eq('id', contentId).throwOnError();
                expect(deletion.error).toBeNull();
            }
        }
    },
});

// PCM mono, 8 kHz. Test browser media events without a network audio provider.
function silentWave() {
    const size = 120 * 8000 * 2;
    const wav = Buffer.alloc(44 + size);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(size + 36, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(size, 40);
    return wav;
}
