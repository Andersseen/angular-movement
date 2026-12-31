import { expect, test } from '@playwright/test';

/**
 * No route may scroll sideways as a page, at any width from a small phone to a desktop (audit AM08).
 * Wide content (code, tables, demo stages) scrolls inside its own box, which this does not forbid.
 */
const WIDTHS = [320, 360, 375, 390, 414, 430, 768, 1024, 1440];

const ROUTES = [
  '/',
  '/templates',
  '/docs',
  '/docs/get-started',
  '/docs/api',
  '/docs/presets',
  '/docs/patterns',
  '/docs/accessibility',
  '/docs/reference',
  '/docs/reference/move-enter-directive',
  '/docs/reference/move-transform',
  '/docs/recipes/dialog',
  '/docs/recipes/toasts',
  '/docs/guides/enter',
  '/docs/guides/signals',
  '/docs/guides/orchestration',
  '/demos',
  '/demos/text',
  '/demos/values',
  '/demos/layout',
  '/demos/smooth-scroll',
];

for (const route of ROUTES) {
  test(`${route} never overflows the page horizontally`, async ({ page }) => {
    await page.setViewportSize({ width: WIDTHS[0], height: 800 });
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await page.waitForLoadState('networkidle');

    const problems: string[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const { overflow, culprits } = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const root = document.documentElement;
        const overflow = root.scrollWidth - root.clientWidth;
        // `overflow-x: hidden/clip` on the root would hide the symptom, so elements count too.
        const contained = (el: Element): boolean => {
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (getComputedStyle(p).overflowX !== 'visible') return true;
          }
          return false;
        };
        const culprits = [...document.querySelectorAll('main *, header *, footer *')]
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && box.right > root.clientWidth + 1;
          })
          .filter((el) => getComputedStyle(el).position !== 'fixed' && !contained(el))
          .slice(0, 3)
          .map((el) => {
            const right = Math.round(el.getBoundingClientRect().right);
            return `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}@${right}`;
          });
        return { overflow, culprits };
      });
      if (overflow > 0 || culprits.length > 0) {
        problems.push(`${width}px: +${overflow} ${culprits.join(' ')}`);
      }
    }
    expect(problems).toEqual([]);
  });
}
