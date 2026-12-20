import { defineConfig, devices } from '@playwright/test';

// Always serve the output of the preceding build, even if a developer has
// PLAYWRIGHT_BASE_URL set for the independent live smoke suite.
const baseURL = 'https://127.0.0.1:3443';

export default defineConfig({
    testDir: './tests/e2e',
    testMatch: ['**/home.spec.ts', '**/critical-journey.spec.ts'],
    forbidOnly: true,
    retries: process.env.CI ? 1 : 0,
    workers: 1,
    reporter: [
        ['line'],
        ['html', { outputFolder: 'playwright-report-compiled', open: 'never' }],
        ...(process.env.GITHUB_STEP_SUMMARY ? [['./scripts/ci-browser-profile.mjs', { compiled: true }] as [string, { compiled: boolean }]] : []),
    ],
    use: { baseURL, ignoreHTTPSErrors: true, trace: 'retain-on-failure' },
    projects: [
        {
            name: 'desktop-chromium',
            use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 1440, height: 900 } },
        },
        {
            name: 'mobile-webkit',
            use: { ...devices['iPhone 14'], browserName: 'webkit' },
        },
    ],
    webServer: [
        {
            command: 'npm run start -- --hostname 127.0.0.1 --port 3100',
            env: { NODE_ENV: 'production', PLAYWRIGHT_TEST: '0' },
            url: 'http://127.0.0.1:3100/window.svg',
            reuseExistingServer: false,
        },
        {
            command: 'node scripts/compiled-test-https.mjs',
            url: `${baseURL}/window.svg`,
            ignoreHTTPSErrors: true,
            reuseExistingServer: false,
        },
    ],
});
