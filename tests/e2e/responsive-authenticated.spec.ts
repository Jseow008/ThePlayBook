import { expect, type Locator, type Page } from '@playwright/test';
import {
    expectLocatorCenterNotCovered,
    expectMobileChromeDoesNotCoverTarget,
    expectMobileHeaderVisibilityAtScrollPositions,
    expectResponsiveRouteHealth,
    installResponsiveErrorGuard,
} from './helpers/responsive';
import { test } from './helpers/reader-session';

test.use({ trace: 'off' });

interface AuthenticatedResponsiveRoute {
    chrome: 'immersive' | 'standard';
    path: string;
    target: (page: Page) => Locator;
}

const authenticatedResponsiveRoutes: AuthenticatedResponsiveRoute[] = [
    {
        path: '/notes',
        chrome: 'standard',
        target: (page) => page.locator('main').first(),
    },
    {
        path: '/ask',
        chrome: 'immersive',
        target: (page) => page.locator('main').first(),
    },
];

test.describe('responsive authenticated routes', () => {
    test.describe.configure({ timeout: 75_000 });

    for (const route of authenticatedResponsiveRoutes) {
        test(`${route.path} has no unintended document overflow`, async ({ page, reader }) => {
            const guard = installResponsiveErrorGuard(page);

            const response = await reader.open(route.path);
            expect(response?.ok() || response?.status() === 304).toBe(true);

            const target = route.target(page);
            if (route.path === '/notes' && process.env.RESPONSIVE_LOCAL_AUTH === '1' && (page.viewportSize()?.width ?? 1024) < 1024) {
                // The empty heading can render before auth, then yield to three loading cards.
                // Scrolling those cards to the bottom lets the shorter list scroll us back up
                // when it resolves, correctly revealing the header before the blur assertion.
                await expect(page.getByTestId('mobile-header').getByRole('button', { name: 'Open user menu', exact: true }))
                    .toBeVisible({ timeout: 20_000 });
                await expect(target.getByRole('heading', { name: 'No notes found', exact: true }))
                    .toBeVisible({ timeout: 20_000 });
            }
            await expectResponsiveRouteHealth(page, target);

            if (route.chrome === 'standard') {
                await expectMobileChromeDoesNotCoverTarget(page, target);
                await expectMobileHeaderVisibilityAtScrollPositions(page);
            }

            if (route.chrome === 'immersive') {
                await expect(page.getByTestId('mobile-header')).toHaveCount(0);
                await expect(page.getByTestId('mobile-bottom-nav')).toHaveCount(0);
                await expectMobileChromeDoesNotCoverTarget(page, target);
            }

            guard.assertNoCriticalErrors();
        });
    }

    test('landscape questions keep Send and a multiline draft above the keyboard', async ({ page, reader }, info) => {
        test.skip(info.project.name !== 'mobile-landscape', 'Landscape keyboard regression');
        for (const [path, label] of [['/ask', 'Send message'], ['/ask?scope=notes', 'Send notes question']]) {
            await page.setViewportSize({ width: 844, height: 390 });
            await reader.open(path);
            const input = page.getByRole('textbox');
            const send = page.getByRole('button', { name: label, exact: true });
            for (const lines of [2, 9]) {
                const question = Array(lines).fill('Keep my question').join('\n');
                await input.fill(question);
                for (const height of [390, 320, 230]) {
                    await page.setViewportSize({ width: 844, height });
                    await expect(input).toHaveValue(question);
                    for (const control of [input, send]) {
                        await expect(control).toBeInViewport({ ratio: 1 });
                        await expectLocatorCenterNotCovered(control);
                    }
                    const box = await send.boundingBox();
                    expect(box?.width).toBeGreaterThanOrEqual(44);
                    expect(box?.height).toBeGreaterThanOrEqual(44);
                }
            }
        }
    });

    test('/library/my-list keeps empty-state CTA reachable', async ({ page, reader }) => {
        const guard = installResponsiveErrorGuard(page);

        const response = await reader.open('/library/my-list');
        expect(response?.ok() || response?.status() === 304).toBe(true);

        const target = page.getByRole('link', { name: /browse library/i }).or(page.locator('main').first()).first();
        await expectResponsiveRouteHealth(page, target);
        await expectMobileChromeDoesNotCoverTarget(page, target);
        await expectMobileHeaderVisibilityAtScrollPositions(page);

        guard.assertNoCriticalErrors();
    });
});
