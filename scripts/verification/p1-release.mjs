// Run against the candidate application with its corresponding Supabase configuration.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const origin = new URL(process.env.P1_APP_URL).origin;
const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(api, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
});
function checked(result) {
    if (result.error) throw result.error;
    return result.data;
}
const item = checked(
    await admin
        .from('content_item')
        .select('id,title,reading_revision,segment(id,order_index,markdown_body,deleted_at)')
        .eq('id', process.env.P1_CONTENT_ID)
        .eq('status', 'verified')
        .single(),
);
const sections = item.segment
    .filter((section) => !section.deleted_at)
    .sort((a, b) => a.order_index - b.order_index);
assert(sections.length >= 2, 'Select a published title with at least two sections');
const passage = sections[0].markdown_body.match(/[A-Za-z][A-Za-z ,]{6,60}/)?.[0].trim();
assert(passage, 'First section must contain a selectable passage');
const email = 'p1-release-' + randomUUID() + '@example.invalid';
const password = randomUUID() + 'aB9!';
const browser = await chromium.launch();
const clients = [];
let userId;
async function session(mobile) {
    const cookies = new Map();
    const client = createServerClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        cookies: {
            getAll: () => [...cookies.values()],
            setAll: (values) => values.forEach(({ name, value }) => cookies.set(name, { name, value })),
        },
    });
    checked(await client.auth.signInWithPassword({ email, password }));
    clients.push(client);
    const context = await browser.newContext({
        baseURL: origin,
        hasTouch: mobile,
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
    });
    context.setDefaultTimeout(30000);
    await context.addCookies([...cookies.values()].map((cookie) => ({ ...cookie, url: origin })));
    await context.route('**/api/account-data/snapshots', limited);
    return { page: await context.newPage(), client };
}
async function limited(route) {
    await route.fulfill({
        status: 429,
        headers: { 'retry-after': '120' },
        json: { error: { code: 'RATE_LIMITED' } },
    });
}
async function waitForIndex(client) {
    await expect
        .poll(
            async () => {
                const status = checked(
                    await client.rpc('personal_evidence_index_status', {
                        p_scope: { version: 1, itemType: 'all' },
                    }),
                );
                return status.total_records > 0 && status.total_records === status.ready_records;
            },
            { timeout: 90000, intervals: [1000, 2000, 4000] },
        )
        .toBe(true);
}
try {
    userId = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
    checked(
        await admin
            .from('profiles')
            .update({ onboarding_state: { completed: true }, is_internal: true })
            .eq('id', userId),
    );
    const { page: reader } = await session(true);
    await reader.goto('/read/' + item.id);
    await reader.getByRole('button', { name: 'Save ' + item.title + ' to Library', exact: true }).tap();
    const first = reader.locator('[data-reader-segment-id="' + sections[0].id + '"] > button');
    if ((await first.getAttribute('aria-expanded')) === 'false') await first.tap();
    await reader.getByRole('button', { name: 'Mark complete and continue', exact: true }).tap();
    await expect
        .poll(
            async () => {
                const row = checked(
                    await admin
                        .from('user_library')
                        .select('is_bookmarked,progress')
                        .eq('user_id', userId)
                        .eq('content_id', item.id)
                        .maybeSingle(),
                );
                return row?.is_bookmarked && row.progress?.completed?.length;
            },
            { timeout: 30000 },
        )
        .toBe(1);
    const { page: library } = await session(false);
    await library.goto('/library/my-list');
    await expect(library.getByRole('heading', { name: item.title, exact: true }).first()).toBeVisible({
        timeout: 30000,
    });
    await library.goto('/library/reading');
    await expect(library.getByRole('heading', { name: item.title, exact: true }).first()).toBeVisible({
        timeout: 30000,
    });
    await expect(
        library.getByText('1 of ' + sections.length + ' sections completed', { exact: true }),
    ).toBeVisible();
    console.log(
        'PASS Fresh browser recovered the saved title and partial reading progress with snapshots unavailable.',
    );

    const original = 'My lantern pause is to write a short question before answering.';
    const edited = 'My lantern pause is to draw a violet triangle before replying.';
    const create = await reader.request.post('/api/library/highlights', {
        data: {
            content_item_id: item.id,
            content_revision: item.reading_revision,
            segment_id: sections[0].id,
            highlighted_text: passage,
            note_body: original,
        },
    });
    assert(create.ok(), 'Create note returned HTTP ' + create.status());
    const { page, client } = await session(true);
    await waitForIndex(client);
    await page.route('**/api/account-data/user_library?*', limited);
    const failedSync = page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/account-data/user_library' && r.status() === 429,
    );
    await Promise.all([failedSync, page.goto('/notes')]);
    await page.getByRole('button', { name: 'Edit note', exact: true }).tap();
    await page.getByLabel('Your note', { exact: true }).fill(edited);
    const [save] = await Promise.all([
        page.waitForResponse(
            (r) => r.url().includes('/api/library/highlights/') && r.request().method() === 'PATCH',
        ),
        page.getByRole('button', { name: 'Save changes', exact: true }).tap(),
    ]);
    assert(save.ok(), 'Save returned HTTP ' + save.status());
    await expect(page.getByText(edited, { exact: true }).first()).toBeVisible();
    await waitForIndex(client);
    await page.getByRole('button', { name: 'Ask', exact: true }).tap();
    await page
        .getByLabel('Ask a question about these notes', { exact: true })
        .fill('Quote my exact note about the lantern pause.');
    const [answer] = await Promise.all([
        page.waitForResponse(
            (r) => new URL(r.url()).pathname === '/api/chat/notes' && r.request().method() === 'POST',
            { timeout: 90000 },
        ),
        page.getByLabel('Send notes question', { exact: true }).tap(),
    ]);
    assert.equal(answer.status(), 200, 'Ask request failed');
    console.log('PASS Mobile Save and Send accepted ordinary taps during the simulated sync failure.');
    const citations = page.getByRole('navigation', { name: 'Supporting passages' });
    await expect(citations).toBeVisible({ timeout: 90000 });
    await expect(citations.locator('..').getByText(edited, { exact: true })).toBeVisible();
    const [citation] = await Promise.all([
        page.waitForEvent('popup'),
        citations.getByRole('link').first().tap(),
    ]);
    await expect(citation.getByRole('heading', { name: 'Verified passage' })).toBeVisible({ timeout: 30000 });
    await expect(citation.locator('mark').filter({ hasText: edited })).toHaveText(edited, { timeout: 30000 });
    console.log('PASS Ask quoted the edited note and its citation opened the same text.');
} finally {
    try {
        await browser.close();
    } finally {
        try {
            for (const client of clients) checked(await client.auth.signOut({ scope: 'local' }));
        } finally {
            if (userId) checked(await admin.auth.admin.deleteUser(userId));
        }
    }
}
