import { expect, type Page } from '@playwright/test';
import {
    expectElementContainedInViewport,
    expectFocusedInputVisibleAfterKeyboard,
    expectLocatorCenterNotCovered,
    expectNoDocumentHorizontalScroll,
    expectOverlayCloseRestoresFocusAndScroll,
    installResponsiveErrorGuard,
} from './helpers/responsive';
import { observeNoteSave, test } from './helpers/reader-session';

test.use({ trace: 'off' });

function readPathFromPreviewPath(previewPath: string | null) {
    if (!previewPath) return null;

    const { pathname } = new URL(previewPath, 'http://localhost');
    const match = pathname.match(/^\/preview\/([^/]+)$/);

    return match ? `/read/${match[1]}` : null;
}

async function resolveReadPath(page: Page) {
    const configuredReadPath = process.env.RESPONSIVE_READ_PATH?.trim() || process.env.SMOKE_READ_PATH?.trim();
    if (configuredReadPath) return configuredReadPath;

    const configuredPreviewPath = process.env.RESPONSIVE_PREVIEW_PATH?.trim();
    let previewPath = configuredPreviewPath || null;

    if (!previewPath) {
        await page.goto('/browse', { waitUntil: 'domcontentloaded' });
        const previewLink = page.locator('a[href^="/preview/"]').first();
        if (await previewLink.count() === 0) return null;

        await expect(previewLink).toBeVisible({ timeout: 20_000 });
        previewPath = await previewLink.getAttribute('href');
    }

    if (!previewPath) return null;

    await page.goto(previewPath, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });

    const readLink = page.getByRole('link', { name: /read summary|^read$/i }).first();
    if (await readLink.count() > 0) {
        await expect(readLink).toBeVisible({ timeout: 5_000 });
        return readLink.getAttribute('href');
    }

    return readPathFromPreviewPath(previewPath);
}

function visibleNotesSearchInput(page: Page) {
    return page.getByRole('textbox', { name: 'Search notes, highlights, sources, sections', exact: true });
}

test.describe('responsive authenticated high-risk surfaces', () => {
    test.describe.configure({ timeout: 75_000 });

    test('/notes keeps sticky filters and Ask panel reachable', async ({ page, reader }) => {
        const guard = installResponsiveErrorGuard(page);

        const response = await reader.open('/notes');
        expect(response?.ok() || response?.status() === 304).toBe(true);
        await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });

        const searchInput = visibleNotesSearchInput(page);
        await expectFocusedInputVisibleAfterKeyboard(page, searchInput);
        await expectNoDocumentHorizontalScroll(page);

        const viewport = page.viewportSize();
        if (viewport && viewport.width >= 1024) {
            const opener = page.getByRole('button', { name: /^(ask these notes|close notes AI)$/i });
            const panel = page.getByTestId('notes-ask-sidebar-panel');

            await expectOverlayCloseRestoresFocusAndScroll(page, {
                opener,
                overlay: panel,
                open: async () => {
                    await opener.click();
                },
                close: async () => {
                    await page.getByRole('button', { name: 'Close notes AI', exact: true }).click();
                },
                assertClosed: async () => {
                    await expect(panel).toHaveCount(0);
                    await expect(opener).toBeFocused();
                },
            });
        }

        guard.assertNoCriticalErrors();
    });

});

test.describe('responsive authenticated Reader', () => {
    test.describe.configure({ timeout: 75_000 });
    test.use({ timedReader: true });

    test('/read notes drawer and audio mini-player remain reachable', async ({ page, reader }) => {
        const guard = installResponsiveErrorGuard(page);

        // Disposable sessions already have cookies and a known Reader path.
        // Leaving Notes during hydration can abort its in-flight auth request.
        if (!reader.timedPath) await reader.open('/notes');
        const readPath = reader.timedPath ?? await resolveReadPath(page);
        if (!readPath) {
            test.skip(true, 'No readable content path was available; set RESPONSIVE_READ_PATH for this environment.');
            return;
        }

        await page.goto(readPath, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });

        const notesOpener = page.getByLabel('Open notes drawer');
        const drawer = page.getByTestId('reader-notes-drawer');
        await expect(notesOpener).toBeVisible({ timeout: 20_000 });
        await expectOverlayCloseRestoresFocusAndScroll(page, {
            opener: notesOpener,
            overlay: drawer,
            open: async () => {
                await notesOpener.click();
                await expect(drawer).toHaveAttribute('data-state', 'open', { timeout: 20_000 });
            },
            close: async () => {
                await page.getByLabel('Close notes drawer').click();
            },
            assertClosed: async () => {
                await expect(drawer).toHaveAttribute('data-state', 'closed', { timeout: 20_000 });
                await expect(notesOpener).toBeFocused();
            },
        });

        const playButton = page.getByRole('button', { name: /^play$/i }).first();
        if (reader.timedPath) {
            await expect(playButton).toBeVisible();
            await playButton.click();
            const miniPlayer = page.getByRole('region', { name: 'Audio mini player' });
            await expect(miniPlayer).toBeVisible();
            await expectElementContainedInViewport(miniPlayer, { tolerance: 2 });
            // Docking moves the Notes button. Require it to settle and receive
            // pointer events before checking its centre without opening it.
            await notesOpener.click({ trial: true, timeout: 5_000 });
            await expectLocatorCenterNotCovered(notesOpener);

            const first = page.getByRole('button', { name: /01 .*First passage/ });
            const second = page.getByRole('button', { name: /02 .*Second passage/ });
            const passage = page.locator('[data-segment-id] p').filter({ hasText: 'First passage begins here.' });
            await expect(first).toHaveAttribute('aria-expanded', 'true');
            const actions = page.getByRole('group', { name: 'Passage actions' });
            const pause = miniPlayer.getByRole('button', { name: 'Pause mini player' });
            const follow = miniPlayer.getByRole('button', { name: 'Follow', exact: true });
            // Reproduce a drag from the paragraph into the floating player.
            // Both the selection and the transport must remain usable.
            if ((page.viewportSize()?.width ?? 0) < 1024) {
                await expect(first).toBeInViewport();
                await expect(passage).toBeInViewport();
                await passage.click({ position: { x: 24, y: 14 }, trial: true });
                const dock = (await miniPlayer.boundingBox())!;
                const body = (await passage.boundingBox())!;
                const x = body.x + 45;
                expect(dock.y - 48).toBeGreaterThan(body.y);
                expect(dock.y + 29).toBeLessThan(body.y + body.height);
                await page.mouse.move(x, dock.y - 48);
                await page.mouse.down();
                await page.mouse.move(x + 83, dock.y + 29, { steps: 8 });
                await page.mouse.up();
                await expect(actions).toBeVisible();
                await expectLocatorCenterNotCovered(pause);
                await expectLocatorCenterNotCovered(actions.getByRole('button', { name: 'Highlight text' }));
                await expect.poll(() => passage.evaluate(p => {
                    const selected = window.getSelection();
                    return !!selected && !selected.isCollapsed && p.contains(selected.anchorNode) && p.contains(selected.focusNode);
                })).toBe(true);
                await page.keyboard.press('Escape');
                await expect(actions).toBeHidden();
                await follow.click();
            }
            await passage.click({ position: { x: 24, y: 14 } });
            await expect(actions).toBeVisible();
            for (const name of ['Highlight text', 'Add note', 'Copy', 'Ask AI']) {
                await expectLocatorCenterNotCovered(actions.getByRole('button', { name, exact: true }));
            }
            // Cross the 15-second boundary with normal playback. An intercepted
            // WAV response may not support seeking to an unbuffered offset.
            await expect(first).toHaveAccessibleName(/Playing now/i);
            await expect(second).toHaveAccessibleName(/Playing now/i, { timeout: 22_000 });
            await expect(pause).toBeVisible();
            await expect(first).toHaveAttribute('aria-expanded', 'true');
            await expect(actions).toBeVisible();
            await actions.getByRole('button', { name: 'Add note' }).click();
            const editor = page.getByRole('dialog', { name: 'Add note' });
            await expect(editor.locator('blockquote')).toContainText('First passage begins here.');
            const note = 'Keep this passage while listening.';
            await editor.getByRole('textbox').fill(note);
            await observeNoteSave(page, test.info(), reader, note, async () => {
                await editor.getByRole('button', { name: 'Save note' }).click();
                await expect(editor).toBeHidden();
            });
            await follow.click();
            await expect(second).toHaveAttribute('aria-expanded', 'true');
            await notesOpener.click();
            await page.getByRole('button', { name: 'Open passage in First passage' }).click();
            await expect(first).toHaveAttribute('aria-expanded', 'true');
            await expect(page.locator('mark[data-id]').first()).toBeInViewport();
            await expect(second).toHaveAccessibleName(/Playing now/i);
            await expectLocatorCenterNotCovered(follow);
        } else if (await playButton.count() > 0) {
            await playButton.click().catch(() => undefined);
            await page.mouse.wheel(0, 700);

            const miniPlayer = page.getByRole('region', { name: /audio mini player/i });
            if (await miniPlayer.count() > 0 && await miniPlayer.isVisible()) {
                await expectElementContainedInViewport(miniPlayer, { tolerance: 2 });
                await expectLocatorCenterNotCovered(notesOpener);
            }
        }

        await expectNoDocumentHorizontalScroll(page);
        guard.assertNoCriticalErrors();
    });
});
