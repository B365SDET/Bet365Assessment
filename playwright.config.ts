import { defineConfig, devices } from '@playwright/test';

/**
 * Projects:
 *  - api        API tests (tests/api): run once; HTTP has no browser, so running them per browser
 *               would only triple the time and the load on the shared site.
 *  - framework  Self-tests of the framework (self-healing, retry, schema drift, data sources).
 *  - chromium / firefox / webkit   UI tests (tests/e2e) on all three browser engines.
 *
 * All projects run in parallel (fullyParallel + one worker per CPU locally, 2 on CI): every test
 * gets its own browser context, so there is no shared state between tests.
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* One retry everywhere: the shared public site intermittently returns HTTP 5xx (see
     tests/fixtures.ts). Retries do not hide problems: a test that only passes on retry is
     reported as "flaky" (with the failed attempt's evidence) in both HTML reports. */
  retries: 1,
  /* Parallel locally (one worker per CPU core); 2 on CI to stay gentle with the shared public site. */
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    /* Custom dashboard built from the real run results: KPIs, traceability, browser matrix,
       self-heal / retry / schema-drift insights, steps, screenshots, videos and traces.
       Output: dashboard-report/index.html */
    ['./reporters/dashboard/dashboard-reporter.ts', { outputFile: 'dashboard-report/index.html' }],
  ],
  use: {
    baseURL: process.env.BASE_URL ?? 'https://automationexercise.com',
    /* Evidence for every UI test, passed or failed: a final-state screenshot and a video recording.
       Traces (DOM snapshots, network, console) are kept for failed tests. API tests attach their
       request/response exchange instead. */
    screenshot: 'on',
    video: 'on',
    trace: 'retain-on-failure',
  },

  projects: [
    { name: 'api', testDir: './tests/api' },
    { name: 'framework', testDir: './tests/framework', use: { ...devices['Desktop Chrome'], video: 'off' } },
    { name: 'chromium', testDir: './tests/e2e', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', testDir: './tests/e2e', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', testDir: './tests/e2e', use: { ...devices['Desktop Safari'] } },
  ],
});
