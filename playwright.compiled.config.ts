import { defineConfig, devices } from '@playwright/test';

// Always serve the output of the preceding build, even if a developer has
// PLAYWRIGHT_BASE_URL set for the independent live smoke suite.
const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
    testDir: './tests/e2e',
    testMatch: ['**/home.spec.ts', '**/critical-journey.spec.ts'],
    forbidOnly: true,
    retries: process.env.CI ? 1 : 0,
    workers: 1,
    reporter: [['line'], ['html', { outputFolder: 'playwright-report-compiled', open: 'never' }]],
    use: { baseURL, trace: 'retain-on-failure' },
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
    webServer: {
        command: 'npm run start -- --hostname 127.0.0.1 --port 3100',
        env: { NODE_ENV: 'production', PLAYWRIGHT_TEST: '0' },
        url: `${baseURL}/window.svg`,
        reuseExistingServer: false,
    },
});
