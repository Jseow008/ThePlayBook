import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createServerClient, type SetAllCookies } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('admin can edit twice, review the saved draft and explicitly publish while preserving a reflection', async ({ context, page, baseURL }, info) => {
    test.skip(process.env.RESPONSIVE_LOCAL_AUTH !== '1' || !['desktop-chromium', 'mobile-iphone'].includes(info.project.name),
        'Only for the disposable local desktop and mobile suite');
    test.slow();
    const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_KEY: service } = process.env;
    const local = (address: string) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(address).hostname);
    if (!baseURL || !url || !local(baseURL) || !local(url) || !anon || !service) {
        throw new Error('Requires a loopback app and disposable local Supabase');
    }
    await page.route(new URL('/flux/**', baseURL).href, route => route.fulfill({ body: '', status: 200 }));
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const cookies = new Map<string, string>();
    const auth = createServerClient(url, anon, { cookies: {
        getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
        setAll: (values: Parameters<SetAllCookies>[0]) => { for (const { name, value } of values) cookies.set(name, value); },
    } });
    const id = randomUUID();
    const email = `edition-${id}@example.invalid`;
    const password = `${randomUUID()}Aa1!`;
    const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw created.error ?? new Error('Missing local user');
    const userId = created.data.user.id;
    let draft: string | undefined;
    try {
        await db.from('profiles').update({ role: 'admin', is_internal: true }).eq('id', userId).select('id').single().throwOnError();
        const signed = await auth.auth.signInWithPassword({ email, password });
        expect(signed.data.user?.id).toBe(userId);
        await context.addCookies(Array.from(cookies, ([name, value]) => ({ name, value, url: baseURL, sameSite: 'Lax' as const })));
        await db.from('content_item').insert({
            id, title: `Edition ${id}`, type: 'article', status: 'verified', category: 'Business',
            cover_image_url: new URL('/window.svg', baseURL).href,
            quick_mode_json: { hook: 'Test hook', big_idea: 'Original', key_takeaways: ['A saved idea'] },
        }).throwOnError();
        await db.from('segment').insert({ item_id: id, order_index: 0, title: 'Section one', markdown_body: 'Example passage for review.' }).throwOnError();
        const item = async (key: string) => (await db.from('content_item')
            .select('updated_at,reading_revision,quick_mode_json,status,deleted_at').eq('id', key).single().throwOnError()).data!;
        const original = await item(id);
        await db.from('user_reflections').insert({ user_id: userId, content_item_id: id,
            prompt: 'What matters?', reflection_text: 'Original reflection', content_revision: original.reading_revision }).throwOnError();
        const copy = await db.rpc('admin_create_content_version', { p_source_id: id, p_source_updated_at: original.updated_at }).throwOnError();
        if (!copy.data || typeof copy.data !== 'string') throw new Error('Missing linked draft');
        draft = copy.data;
        await page.goto(`/admin/content/${draft}/edit`);
        const editor = page.getByLabel('Big Idea', { exact: true });
        const publish = page.getByRole('button', { name: 'Publish updated version', exact: true });
        const save = page.getByRole('button', { name: 'Save and review updated version', exact: true });
        let stamp = (await item(draft)).updated_at;
        await expect(editor).toHaveValue('Original');
        const otherTab = await context.newPage();
        await otherTab.goto(`/admin/content/${draft}/edit`);
        const otherEditor = otherTab.getByLabel('Big Idea', { exact: true });
        await expect(otherEditor).toHaveValue('Original');
        await otherEditor.click();
        await otherEditor.press('ControlOrMeta+a');
        await otherTab.keyboard.insertText('Unpublished change from another tab');
        await expect(otherEditor).toHaveValue('Unpublished change from another tab');
        for (const idea of ['First saved idea', 'Final reviewed idea']) {
            await editor.click();
            await editor.press('ControlOrMeta+a');
            await page.keyboard.insertText(idea);
            await expect(editor).toHaveValue(idea);
            await expect(publish).toHaveCount(0);
            const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/admin/content/' + draft));
            await save.click();
            const result = await saved;
            expect(result.request().postDataJSON()).toMatchObject({
                source_updated_at: stamp, quick_mode_json: { big_idea: idea },
            });
            expect(result.status()).toBe(200);
            const row = await item(draft);
            expect(row.updated_at).not.toBe(stamp);
            expect((await result.json()).data.updated_at).toBe(row.updated_at);
            stamp = row.updated_at;
            expect(row).toMatchObject({ status: 'draft', quick_mode_json: { big_idea: idea } });
            await expect(publish).toBeEnabled({ timeout: 15000 });
        }
        const conflict = otherTab.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith('/api/admin/content/' + draft));
        await otherTab.getByRole('button', { name: 'Save as Draft' }).click();
        expect((await conflict).status()).toBe(409);
        const warning = otherTab.getByRole('alert').filter({ hasText: 'edits are still in this tab' });
        await expect(warning).toBeFocused();
        await expect(warning).toBeInViewport();
        await expect(otherTab.getByRole('button', { name: 'Copy edits' })).toBeInViewport();
        await expect(otherEditor).toHaveValue('Unpublished change from another tab');
        await expect(otherTab.getByRole('button', { name: 'Save and review updated version' })).toBeDisabled();
        await expect(otherTab.getByRole('button', { name: 'Publish updated version' })).toHaveCount(0);
        await otherTab.close();
        await page.bringToFront();
        expect(await item(id)).toMatchObject({ deleted_at: null, status: 'verified', quick_mode_json: { big_idea: 'Original' } });
        const published = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/admin/content/' + id + '/replacement'));
        await publish.click();
        expect((await published).status()).toBe(200);
        await expect(page).toHaveURL(/\/admin\/content(?:\?.*)?$/);
        expect((await item(id)).deleted_at).not.toBeNull();
        expect(await item(draft)).toMatchObject({ deleted_at: null, status: 'verified', quick_mode_json: { big_idea: 'Final reviewed idea' } });
        const notes = await db.from('user_reflections').select('content_item_id,reflection_text').eq('user_id', userId).throwOnError();
        expect(notes.data).toEqual([{ content_item_id: id, reflection_text: 'Original reflection' }]);
    } finally {
        try {
            await db.from('content_replacement').delete().eq('source_id', id).throwOnError();
            await db.from('user_reflections').delete().eq('user_id', userId).throwOnError();
            if (draft) await db.from('content_item').delete().eq('id', draft).throwOnError();
            await db.from('content_item').delete().eq('id', id).throwOnError();
        } finally {
            const removed = await db.auth.admin.deleteUser(userId);
            if (removed.error) throw removed.error;
        }
    }
});
