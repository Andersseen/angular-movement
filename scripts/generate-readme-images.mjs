#!/usr/bin/env node
/**
 * Renders the two README screenshots (`.github/assets/hero.png`, `demos.png`) and the social card
 * (`public/og-image.png`, 1200 × 630) from the running site, so they can be repeated after a design or version change instead of going stale.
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

  // The social card: the site's own logo, headline and demo, laid out at the size networks ask for.
  const card = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  await card.goto(base);
  await card.locator('app-root[data-hydrated="true"]').waitFor();
  await card.getByRole('button', { name: 'Publish', exact: true }).click();
  await card.locator('[data-completed="3"]').waitFor();
  await card.evaluate(() => {
    const clone = (selector) => document.querySelector(selector).cloneNode(true);
    const box = (style, ...children) => {
      const element = document.createElement('div');
      element.style.cssText = style;
      element.append(...children);
      return element;
    };
    const text = (style, value) => box(style, value);
    const logo = clone('app-navbar nav a[href="/"]');
    logo.style.cssText =
      'display:flex;align-items:center;gap:8px;transform:scale(1.5);transform-origin:left center';
    const title = clone('app-hero h1');
    title.style.cssText = 'margin:0;font-size:72px;line-height:1.04;text-wrap:wrap';
    const demo = clone('app-hero-demo');
    demo.style.cssText = 'display:block;width:380px;flex:none';
    const muted = 'color:var(--color-text-muted)';
    const left = box(
      'display:flex;flex-direction:column;justify-content:space-between;height:100%;flex:1',
      logo,
      title,
      box(
        'display:flex;align-items:center;gap:24px;font-size:22px',
        text(
          'font-family:var(--font-mono);padding:10px 16px;border-radius:10px;' +
            'border:1px solid var(--color-border)',
          'npm i angular-movement',
        ),
        text(muted, 'Angular 21 and 22'),
      ),
    );
    const glow = document.createElement('div');
    glow.className = 'hero-glow';
    glow.style.cssText = 'position:absolute;inset:0;z-index:-1';
    const stage = box(
      'position:relative;isolation:isolate;overflow:hidden;box-sizing:border-box;width:1200px;' +
        'height:630px;padding:64px;display:flex;align-items:center;gap:48px;' +
        'background:var(--color-bg);color:var(--color-text)',
      glow,
      left,
      demo,
    );
    document.body.replaceChildren(stage);
    window.scrollTo(0, 0);
  });
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: resolve('public/og-image.png') });
  console.log('wrote public/og-image.png');
} finally {
  await browser.close();
}
