import { defineConfig, devices } from '@playwright/test';

const e2ePort = Number(process.env['E2E_PORT'] ?? 5173);
const baseURL = `http://127.0.0.1:${e2ePort}`;

/**
 * What also runs on Firefox and WebKit: the behaviour the engines implement differently (WAAPI, pointer
 * events, IntersectionObserver, layout) and the library's own repeat and composition contracts.
 *
 * Deliberately Chromium only:
 * - The clipboard tests (`docs.spec.ts`, `site-experience.spec.ts`, `e2e-static`): Playwright can grant
 *   clipboard permissions only there.
 * - `hero-flow.spec.ts`: launches its own browser with Chromium flags for software WebGL.
 */
const CROSS_BROWSER =
  /(cross-browser|touch|drag-repeat|layout-contract|orchestration|sheet|repeat-contract|composition)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Compiles every route once before the suite, so Vite's on-demand compilation does not eat into
  // timing-sensitive assertions. See e2e/global-setup.ts.
  globalSetup: './e2e/global-setup.ts',
  // The warm-up removes the known cause of flakiness; one retry absorbs ordinary scheduling noise
  // without hiding a reproducible failure.
  retries: 1,
  // Several timing-sensitive tests (mid-animation/mid-scroll assertions from outside the page) are
  // rock-solid single-worker but flake under CI's default parallel worker count — cross-test CPU
  // contention, not a real bug (see docs/ai/STATE.md). Local runs stay parallel for speed.
  workers: process.env['CI'] ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      // The full comprehensive suite (demos, docs, home, composition) runs only here — tripling
      // it across every browser would be slow for little marginal value.
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // A small, high-value smoke suite also runs on Firefox and WebKit to catch browser-specific
      // WAAPI/pointer-event/IntersectionObserver differences — see e2e/cross-browser.spec.ts and
      // "Browser support and testing strategy" in docs/ai/ARCHITECTURE.md. The touch suite
      // (e2e/touch.spec.ts) runs here too: touch/pointer semantics differ most between engines.
      name: 'firefox',
      testMatch: CROSS_BROWSER,
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: CROSS_BROWSER,
      use: { ...devices['Desktop Safari'] },
    },
  ],
  webServer: {
    command: `pnpm exec vite --host 127.0.0.1 --port ${e2ePort}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
