import { test, expect } from '@playwright/test';

test('landing page loads and renders correctly', async ({ page }) => {
    await page.goto('/');

    // Verify the hero heading exists
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    const heroSection = heading.locator('xpath=ancestor::section[1]');

    await expect(heading).toHaveCSS('opacity', '1');
    await expect(heading).toHaveCSS('filter', 'none');
    await expect(heroSection.getByRole('link', { name: 'Explore the library' })).toHaveAttribute('href', '/browse');
    await expect(heroSection.getByRole('link', { name: 'See how it works' })).toHaveAttribute('href', '#how-it-works');
    await expect(page.locator('video')).toHaveCount(0);
    const signIn = page.getByRole('link', { name: 'Sign In', exact: true });
    expect((await signIn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const library = page.getByRole('region', { name: 'Explore the library' });
    await expect(library).toBeVisible();
    await expect(library.getByRole('link', { name: 'Browse all', exact: true })).toHaveAttribute('href', '/browse');
    await expect(library.getByRole('link', { name: 'Browse all', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create your free library', exact: true })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: 'Create your free library', exact: true })).toBeVisible();
});

test('browse page loads and renders correctly', async ({ page }) => {
    await page.goto('/browse');

    // Verify the main content area loads
    await expect(page.locator('main, [class*="HomeFeed"], [class*="hero"]').first()).toBeVisible({ timeout: 10000 });
});

test('landing library Browse all navigates to browse', async ({ page }) => {
    await page.goto('/');
    const library = page.getByRole('region', { name: 'Explore the library' });

    // Exercise the library's client-side navigation, not header/footer links.
    await library.getByRole('link', { name: 'Browse all', exact: true }).click();

    // Should navigate to /browse
    await page.waitForURL(/\/browse/, { timeout: 15000 });
    await expect(page).toHaveURL(/\/browse/);
});

test('landing featured card opens its preview on a simple click', async ({ page, isMobile }) => {
    await page.goto('/');
    const card = page.getByTestId('featured-reads-carousel').getByRole('link').first();
    await expect(card).toBeVisible();
    const href = await card.getAttribute('href');
    expect(href).toMatch(/^\/preview\//);

    if (isMobile) await card.tap();
    else await card.click();

    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('h1')).toBeVisible();
});

test('landing shelf has unique links and only moves on request', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const shelf = page.getByTestId('featured-reads-carousel');
    const links = shelf.getByRole('link');
    await expect(links.first()).toBeVisible();
    const hrefs = await links.evaluateAll(nodes => nodes.map(n => n.getAttribute('href')));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    await expect(page.getByRole('button', { name: /Pause featured reads/ })).toHaveCount(0);
    if (await shelf.evaluate(el => el.scrollWidth > el.clientWidth + 1)) {
        const prev = page.getByRole('button', { name: 'Previous titles' });
        await expect(prev).toBeDisabled();
        await page.getByRole('button', { name: 'Next titles' }).click();
        await expect.poll(() => shelf.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
        await prev.click();
        await expect.poll(() => shelf.evaluate(el => el.scrollLeft)).toBeLessThanOrEqual(1);
    }
    const card = links.first();
    const href = await card.getAttribute('href');
    await card.focus();
    await card.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test('guest can annotate a passage and revisit the saved note', async ({ page }) => {
    await page.goto('/#how-it-works');
    const tap = (name: string) => page.getByRole('button', { name, exact: true }).click();
    await tap('Notes');
    const sentence = page.getByRole('button', { name: /^Habits function/ });
    await sentence.press('Enter');
    await tap('Add note');
    await page.getByLabel('Your note').fill('A takeaway to revisit');
    await tap('Save note');
    await tap('Highlights');
    await tap('Notes');
    await sentence.press('Enter');
    await expect(page.getByText('A takeaway to revisit')).toBeVisible();
    await tap('Delete note');
    await expect(sentence).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/\/#how-it-works$/);
});

test('guest reflection stays in the demo until deleted', async ({ page }) => {
    await page.goto('/#how-it-works');
    await page.getByRole('button', { name: 'Reflections' }).click();
    await page.getByLabel('What idea do you want to remember from this?').fill('Read each day');
    await page.getByRole('button', { name: 'Save reflection' }).click();
    await expect(page.getByText('Read each day')).toBeVisible();
    await page.getByRole('button', { name: 'Edit reflection' }).click();
    await page.getByLabel('What idea do you want to remember from this?').fill('Read before bed');
    await page.getByRole('button', { name: 'Save reflection' }).click();
    await expect(page.getByText('Read before bed')).toBeVisible();
    await page.getByRole('button', { name: 'Delete reflection' }).click();
    await expect(page.getByLabel('What idea do you want to remember from this?')).toHaveValue('');
});

test('public layout chrome is excluded on landing and present on browse', async ({ page }) => {
    await page.goto('/');

    // Landing page should not include app-shell nav links
    await expect(page.locator('a[href="/focus"]')).toHaveCount(0);
    await expect(page.locator('a[href="/search"]')).toHaveCount(0);

    await page.goto('/browse');

    // Browse page should include app-shell nav links
    await expect(page.locator('a[href="/focus"]').first()).toBeAttached();
    await expect(page.locator('a[href="/search"]').first()).toBeAttached();
});
