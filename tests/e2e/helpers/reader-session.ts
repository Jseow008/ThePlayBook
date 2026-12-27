import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { createServerClient, type SetAllCookies } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { expect, test as base, type Page, type Request, type Response, type TestInfo } from '@playwright/test';
import { getResponsiveAuthConfig, loginThroughAdminForm } from './responsive';

const local = process.env.RESPONSIVE_LOCAL_AUTH === '1';
const supplied = getResponsiveAuthConfig();
const loopback = (url: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);

interface ReaderSession {
    open: (path: string) => Promise<Response | null>;
    timedPath?: string;
    highlightReads?: () => number;
    readSavedNote?: (note: string) => Promise<{ rows: number; matches: number }>;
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
        // The CI analytics proxy redirects POSTs that can occupy the browser's
        // connections during playback. Keep disposable sessions off the vendor
        // network. The dedicated analytics spec checks event payloads separately.
        await page.route(new URL('/flux/**', baseURL).href, route => {
            const script = new URL(route.request().url()).pathname.endsWith('.js');
            return route.fulfill(script
                ? { contentType: 'application/javascript', body: '' }
                : { json: { status: 1, featureFlags: {}, featureFlagPayloads: {} } });
        });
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
        let reads = 0;
        let readSavedNote: ReaderSession['readSavedNote'];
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
                const firstSegment = randomUUID();
                await admin.from('segment').insert(['First passage', 'Second passage'].map((title, index) => ({
                    id: index === 0 ? firstSegment : randomUUID(), item_id: contentId, order_index: index, title,
                    start_time_sec: index === 0 ? 0 : 15, end_time_sec: index === 0 ? 15 : 120,
                    markdown_body: `${title} begins here. ` + 'Read and listen to the next idea without losing your place. '.repeat(40),
                }))).throwOnError();
                const item = contentId;
                // Read outside the app cache as the disposable reader, before fixture cleanup.
                readSavedNote = async note => {
                    const { data, error } = await client.from('user_highlights')
                        .select('segment_id,highlighted_text,note_body')
                        .eq('user_id', userId).eq('content_item_id', item)
                        .abortSignal(AbortSignal.timeout(2000));
                    if (error || !data) throw new Error('Reader verification query unavailable');
                    const matches = data.filter(row => row.segment_id === firstSegment
                        && row.highlighted_text === 'First passage begins here.' && row.note_body === note);
                    return { rows: data.length, matches: matches.length };
                };
                const endpoint = new URL('/api/library/highlights', baseURL).href;
                page.on('request', request => {
                    if (request.method() === 'GET' && request.url().split('?')[0] === endpoint) reads++;
                });
                const data = silentWave();
                await page.route('**' + media, route => route.fulfill({ contentType: 'audio/wav', body: data }));
            }
            await provide({
                open: path => page.goto(path), timedPath: contentId && '/read/' + contentId,
                readSavedNote, highlightReads: () => reads,
            });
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

type SaveAttempt = {
    status?: number;
    retryAfterSeconds?: number;
    requestId?: string;
    serverMs?: Record<string, number>;
    headersMs?: number;
    endMs?: number;
    outcome: 'pending' | 'headers' | 'finished' | 'failed';
    result?: 'created' | 'existing' | 'route-limit' | 'write-budget' | 'overlap' | 'revision' | 'unknown';
    payloadMatches: boolean;
};

// Only record categories. Authenticated traces, raw errors and note contents stay out of CI artifacts.
async function classify(response: Response): Promise<SaveAttempt['result']> {
    const json = await response.json().catch(() => null);
    if (response.status() === 200 && ['created', 'existing'].includes(json?.disposition)) return json.disposition;
    if (response.status() === 429) {
        if (json?.error?.message === 'Too many requests.') return 'route-limit';
        if (json?.error?.message === 'Too many changes. Please wait a minute before trying again.') return 'write-budget';
    }
    if (response.status() === 409 && json?.error?.code === 'CONFLICT') {
        if (json.error.details?.relationship) return 'overlap';
        if (json.error.message?.startsWith('This summary changed.')) return 'revision';
    }
    return 'unknown';
}

export async function observeNoteSave(
    page: Page, info: TestInfo, reader: ReaderSession, note: string, save: () => Promise<void>,
) {
    if (!reader.timedPath || !reader.readSavedNote) throw new Error('Missing disposable reader fixture');
    const readSavedNote = reader.readSavedNote;
    const item = reader.timedPath.slice('/read/'.length);
    const endpoint = new URL('/api/library/highlights', page.url()).href;
    const readsBeforeSave = reader.highlightReads?.();
    const requests = new Map<Request, { start: number; attempt: SaveAttempt; response?: Response }>();
    let patches = 0;
    let pageErrors = 0;
    const onPageError = () => { pageErrors++; };
    const onRequest = (request: Request) => {
        if (request.method() === 'PATCH' && request.url().startsWith(endpoint + '/')) patches++;
        if (request.method() !== 'POST' || request.url() !== endpoint) return;
        let payloadMatches = false;
        try {
            const data = request.postDataJSON();
            payloadMatches = data?.content_item_id === item && data?.note_body === note
                && data?.highlighted_text === 'First passage begins here.';
        } catch { /* Only record a mismatch. */ }
        requests.set(request, { start: performance.now(), attempt: { outcome: 'pending', payloadMatches } });
    };
    const onResponse = (response: Response) => {
        const entry = requests.get(response.request());
        if (!entry) return;
        entry.response = response;
        entry.attempt.status = response.status();
        const headers = response.headers();
        const requestId = headers['x-request-id'];
        if (requestId && /^[a-f0-9-]{36}$/.test(requestId)) entry.attempt.requestId = requestId;
        entry.attempt.serverMs = {};
        for (const part of (headers['server-timing'] ?? '').split(',')) {
            const match = /^(admission|auth|overlap|write|handler);dur=(\d+\.\d)$/.exec(part.trim());
            if (match) entry.attempt.serverMs[match[1]] = Number(match[2]);
        }
        const retryAfter = headers['retry-after'];
        if (retryAfter && /^\d{1,6}$/.test(retryAfter)) entry.attempt.retryAfterSeconds = Number(retryAfter);
        entry.attempt.headersMs = Math.round(performance.now() - entry.start);
        entry.attempt.outcome = 'headers';
    };
    const end = (request: Request, outcome: 'finished' | 'failed') => {
        const entry = requests.get(request);
        if (!entry) return;
        entry.attempt.endMs = Math.round(performance.now() - entry.start);
        entry.attempt.outcome = outcome;
    };
    const finished = (request: Request) => end(request, 'finished');
    const failed = (request: Request) => end(request, 'failed');
    page.on('request', onRequest);
    page.on('response', onResponse);
    page.on('requestfinished', finished);
    page.on('requestfailed', failed);
    page.on('pageerror', onPageError);
    let closed = false;
    const start = performance.now();
    try {
        await save();
        closed = true;
    } finally {
        // Preserve the original assertion deadline. Only a failed save gets a second observation.
        const observedMs = Math.round(performance.now() - start);
        const atAssertion = Array.from(requests.values(), entry => entry.attempt.outcome);
        const [persisted, editor] = await Promise.all([
            readSavedNote(note).catch(() => null),
            closed ? null : page.getByRole('dialog', { name: 'Add note' }).evaluate((dialog, expected) => ({
                draftRetained: dialog.querySelector('textarea')?.value === expected,
                readOnly: dialog.querySelector('textarea')?.readOnly,
                alert: !!dialog.querySelector('[role="alert"]'),
            }), note, { timeout: 500 }).catch(() => null),
        ]);
        const followUp = closed ? undefined : await delay(2000).then(() => readSavedNote(note)).catch(() => null);
        page.off('request', onRequest);
        page.off('response', onResponse);
        page.off('requestfinished', finished);
        page.off('requestfailed', failed);
        page.off('pageerror', onPageError);
        const attempts = await Promise.all(Array.from(requests.values(), async ({ attempt, response }) => {
            if (response && attempt.outcome === 'finished') attempt.result = await classify(response).catch(() => 'unknown' as const);
            return attempt;
        }));
        const body = JSON.stringify({
            closed, observedMs, readsBeforeSave, attempts, atAssertion, patches, pageErrors, editor, persisted, followUp,
        });
        await info.attach('reader-note-save', { body, contentType: 'application/json' })
            .catch(() => console.warn('Reader save diagnostic attachment unavailable', body));
        if (closed) {
            expect(attempts).toMatchObject([{ status: 200, outcome: 'finished', payloadMatches: true, result: 'created' }]);
            expect(patches).toBe(0);
            expect(persisted, 'Expected one matching note. Null means the verification query failed.')
                .toEqual({ rows: 1, matches: 1 });
        }
    }
}
