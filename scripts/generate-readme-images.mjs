#!/usr/bin/env node
/**
 * Renders the two README screenshots (`.github/assets/hero.png`, `demos.png`) from the running site,
 * so they can be repeated after a design or version change instead of going stale.
 *
 *   pnpm dev                                  # in another terminal
 *   node scripts/generate-readme-images.mjs   # [--url http://localhost:5173]
 *
 * Needs Playwright's Chromium (`CHROMIUM_PATH` points at another build). Motion is reduced so that
 * every run captures the same, settled page.
 */
import { chromium } from '@playwright/test';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const base = args.includes('--url') ? args[args.indexOf('--url') + 1] : 'http://localhost:5173';
const SHOTS = [
  { path: '/', file: 'hero.png', press: 'Publish', until: '[data-completed="3"]' },
  { path: '/demos/enter', file: 'demos.png' },
];

const executablePath = process.env['CHROMIUM_PATH'];
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  for (const { path, file, press, until } of SHOTS) {
    await page.goto(new URL(path, base).href);
    await page.locator('app-root[data-hydrated="true"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    // The hero background is deferred until the browser is idle.
    await page.waitForLoadState('networkidle');
    if (press) {
      await page.getByRole('button', { name: press, exact: true }).click();
      await page.locator(until).waitFor();
    }
    await page.screenshot({ path: resolve('.github/assets', file) });
    console.log(`wrote .github/assets/${file}`);
  }
} finally {
  await browser.close();
}
