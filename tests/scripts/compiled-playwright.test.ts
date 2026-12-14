import { expect, it } from 'vitest';
import config from '../../playwright.compiled.config';

it('starts the production build on loopback without reusing a development server', () => {
    expect(config.use?.baseURL).toBe('https://127.0.0.1:3443');
    expect(config.webServer).toMatchObject([{
        command: 'npm run start -- --hostname 127.0.0.1 --port 3100',
        url: 'http://127.0.0.1:3100/window.svg',
        env: { NODE_ENV: 'production', PLAYWRIGHT_TEST: '0' },
        reuseExistingServer: false,
    }, {
        command: 'node scripts/compiled-test-https.mjs',
        url: 'https://127.0.0.1:3443/window.svg',
        ignoreHTTPSErrors: true,
        reuseExistingServer: false,
    }]);
});

it('exercises landing and reading on desktop Chromium and mobile WebKit', () => {
    expect(config.testMatch).toEqual(expect.arrayContaining(['**/home.spec.ts', '**/critical-journey.spec.ts']));
    expect(config.projects).toEqual(expect.arrayContaining([
        expect.objectContaining({ use: expect.objectContaining({ browserName: 'chromium' }) }),
        expect.objectContaining({ use: expect.objectContaining({ browserName: 'webkit', isMobile: true }) }),
    ]));
});
