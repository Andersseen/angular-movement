import { defineConfig, devices } from '@playwright/test';

/**
 * Behaviour of the *built* library in Chromium, Firefox and WebKit, without the demo site: each test
 * mounts a small template (or an exact file from `src/docs-snippets`) in an empty page.
 *
 *   pnpm exec ng build movement && pnpm e2e:library
 */
export default defineConfig({
  testDir: './e2e-library',
  fullyParallel: true,
  retries: 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: [['list']],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
