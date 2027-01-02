import { expect, test, type Locator, type Page } from '@playwright/test';
import {
    completeGuestOnboarding,
    expectElementContainedInViewport,
    expectIntentionalHorizontalScroller,
    expectNoDocumentHorizontalScroll,
    expectOverlayCloseRestoresFocusAndScroll,
    installResponsiveErrorGuard,
} from './helpers/responsive';

async function hasHorizontalOverflow(locator: Locator) {
    if (await locator.count() === 0) return false;

    return locator.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
}

async function waitForHorizontalOverflow(locator: Locator) {
    try {
        await expect.poll(() => hasHorizontalOverflow(locator), { timeout: 10_000 }).toBe(true);
        return true;
    } catch {
        return false;
    }
}

async function firstOverflowingLocator(page: Page, testId: string) {
    const locators = page.getByTestId(testId);
    const count = await locators.count();

    for (let index = 0; index < count; index += 1) {
        const candidate = locators.nth(index);
        if (await hasHorizontalOverflow(candidate)) {
            return candidate;
        }
    }

    return null;
}

test.describe('responsive public high-risk surfaces', () => {
    test.beforeEach(async ({ page }) => {
        await completeGuestOnboarding(page);
    });

    test('landing library controls and featured reads stay contained', async ({ page }) => {
        const guard = installResponsiveErrorGuard(page);

        await page.goto('/', { waitUntil: 'domcontentloaded' });

        const browseLink = page.getByRole('region', { name: 'Explore the library' })
            .getByRole('link', { name: 'Browse all', exact: true });
        await expect(browseLink).toBeVisible({ timeout: 20_000 });
        await expect(browseLink).toHaveAttribute('href', '/browse');
        await browseLink.click({ trial: true });
        await expectNoDocumentHorizontalScroll(page);

        const carousel = page.getByTestId('featured-reads-carousel');
        if (!(await waitForHorizontalOverflow(carousel))) {
            test.skip(true, 'Landing featured reads carousel is unavailable for this data set.');
        }

        await expect(carousel).toHaveCount(1);
        await expectIntentionalHorizontalScroller(page, carousel);
        guard.assertNoCriticalErrors();
    });

    test('landing featured reads responds to a native touch swipe', async ({ page }) => {
        test.skip(!page.context().browser()?.browserType().name().includes('chromium'), 'Touch gesture probe uses Chromium CDP.');
        test.skip((page.viewportSize()?.width ?? 0) >= 768, 'Touch gesture probe runs at mobile widths.');

        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const carousel = page.getByTestId('featured-reads-carousel');
        if (!(await waitForHorizontalOverflow(carousel))) {
            test.skip(true, 'Landing featured reads carousel is unavailable for this data set.');
        }

        await expect(carousel).toHaveCount(1);
        await carousel.scrollIntoViewIfNeeded();
        await expect(carousel).toHaveCSS('touch-action', 'auto');
        const box = await carousel.boundingBox();
        expect(box).not.toBeNull();
        if (!box) return;

        const startX = box.x + box.width * 0.8;
        const y = box.y + Math.min(box.height / 2, 120);
        const initialScrollLeft = await carousel.evaluate((element) => element.scrollLeft);
        const cdp = await page.context().newCDPSession(page);

        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: startX, y }],
        });
        for (let step = 1; step <= 5; step += 1) {
            await cdp.send('Input.dispatchTouchEvent', {
                type: 'touchMove',
                touchPoints: [{ x: startX - step * 35, y }],
            });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

        await expect.poll(async () => carousel.evaluate((element) => element.scrollLeft)).toBeGreaterThan(initialScrollLeft + 40);
    });

    test('browse hero and content lanes keep horizontal scrolling scoped', async ({ page }) => {
        const guard = installResponsiveErrorGuard(page);

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/browse', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 });

        const heroContent = page.getByTestId('hero-carousel-content');
        if (await heroContent.count() > 0) {
            await expectElementContainedInViewport(heroContent, { tolerance: 2 });
            const next = heroContent.getByRole('button', { name: 'Next featured title' });
            if (await next.isVisible()) {
                const preview = heroContent.getByRole('link', { name: 'Preview Takeaways' });
                const first = await preview.getAttribute('href');
                expect(first).toBeTruthy();
                await next.click();
                await expect(preview).not.toHaveAttribute('href', first!);
                await heroContent.getByRole('button', { name: 'Previous featured title' }).click();
                await expect(preview).toHaveAttribute('href', first!);
            }
        }

        const laneScroller = await firstOverflowingLocator(page, 'content-lane-scroller');
        if (!laneScroller) {
            test.skip(true, 'No overflowing browse content lane was available for this data set.');
            return;
        }

        const lane = laneScroller.locator('xpath=ancestor::section[1]');
        const seeAll = lane.getByRole('link', { name: 'See all', exact: true });
        if (await seeAll.count()) {
            await expect(seeAll).toHaveCSS('opacity', '1');
            await expect(seeAll).toBeVisible();
        }
        await expectIntentionalHorizontalScroller(page, laneScroller);

        const viewport = page.viewportSize();
        if (viewport && viewport.width >= 768) {
            await laneScroller.evaluate((element) => {
                element.scrollLeft = 0;
            });

            const rightArrow = lane.getByRole('button', { name: 'Scroll right' });
            const leftArrow = lane.getByRole('button', { name: 'Scroll left' });
            await expect(rightArrow).toBeVisible();
            await expect(leftArrow).toBeDisabled();
            await rightArrow.click();
            await expect
                .poll(async () => laneScroller.evaluate((element) => element.scrollLeft), {
                    message: 'Content lane right arrow did not advance the lane',
                })
                .toBeGreaterThan(0);
            await expect(leftArrow).toBeEnabled();
        }

        guard.assertNoCriticalErrors();
    });

    test('a long Focus title and wrapped badges leave the entire preview button visible on a short phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await page.route('**/api/focus', route => route.fulfill({
            json: {
                items: [{
                    id: '10000000-0000-4000-8000-000000000004',
                    title: 'How to Protect Your Attention and Make Time for the Work That Matters Most',
                    author: 'Example Author',
                    category: 'Business & Entrepreneurship',
                    type: 'podcast',
                    duration_seconds: 300,
                    cover_image_url: null,
                    quick_mode_json: {
                        big_idea: 'Prioritise focused work.',
                        hook: 'How can you focus on the work that matters in a world full of distractions? Set up a quiet space for your work and choose one priority. Take breaks to keep your attention sharp.',
                        key_takeaways: ['Reserve time for focused work.', 'Choose one priority.', 'Limit interruptions.'],
                    },
                }],
                pageInfo: { hasMore: false, nextCursor: null },
            },
        }));
        await page.goto('/focus', { waitUntil: 'domcontentloaded' });
        const opener = page.getByTestId('focus-takeaways-opener').first();
        await expect(opener).toBeVisible();
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        // Check the scrolling ancestor before a click can scroll the button into view.
        await expect(opener).toBeInViewport({ ratio: 1 });
        await expectNoDocumentHorizontalScroll(page);
        await opener.click();
        await expect(page.getByTestId('focus-takeaways-sheet')).toBeVisible();
    });

    test('focus cards fit the viewport and mobile takeaways sheet restores state', async ({ page }) => {
        const guard = installResponsiveErrorGuard(page);

        await page.goto('/focus', { waitUntil: 'domcontentloaded' });
        const card = page.getByTestId('focus-feed-card').first();
        if (await card.count() === 0) {
            test.skip(true, 'No focus feed cards were available for this data set.');
        }

        await expect(card).toBeVisible({ timeout: 20_000 });
        await expectElementContainedInViewport(card, { tolerance: 2 });
        await expectElementContainedInViewport(page.getByTestId('focus-card-content').first(), { tolerance: 2 });
        await expectNoDocumentHorizontalScroll(page);

        const viewport = page.viewportSize();
        if (!viewport || viewport.width >= 768) {
            guard.assertNoCriticalErrors();
            return;
        }

        const opener = page.getByTestId('focus-takeaways-opener').first();
        if (await opener.count() === 0) {
            test.skip(true, 'No mobile focus takeaways opener was available for this data set.');
        }

        await expectOverlayCloseRestoresFocusAndScroll(page, {
            opener,
            overlay: page.getByTestId('focus-takeaways-sheet'),
            open: async () => {
                await opener.click();
            },
            close: async () => {
                await page.getByTestId('focus-takeaways-sheet-close').click();
            },
            scrollTolerance: 8,
        });

        guard.assertNoCriticalErrors();
    });
});
