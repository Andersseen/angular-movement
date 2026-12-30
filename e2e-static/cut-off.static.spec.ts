import { expect, test } from '@playwright/test';
import { sitemapRoutes } from './sitemap';

/**
 * Text and controls may not end past the right edge of the screen, where nobody can reach them.
 * `responsive.static.spec.ts` measures whether the page scrolls sideways, so it cannot see content that
 * a parent with `overflow: hidden` cuts off.
 */
const WIDTHS = [320, 390, 768];

/**
 * Leave the screen on purpose, both on the home page: the strip of API names slides by for ever, and the
 * cards of "Here's why" are a carousel with its own buttons.
 */
const DELIBERATE = ':is(.api-marquee, .feature-viewport)';

const SHARDS = 6;

for (let shard = 0; shard < SHARDS; shard++) {
  test(`no text or control is cut off at the right edge (${shard + 1}/${SHARDS})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Elements are measured where they rest, not halfway through an entrance.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const routes = (await sitemapRoutes(page)).filter((_, index) => index % SHARDS === shard);
    expect(routes.length).toBeGreaterThan(10);

    const problems: string[] = [];
    for (const route of routes) {
      await page.goto(route);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const cut = await page.evaluate(async (deliberate) => {
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const edge = document.documentElement.clientWidth + 1;
          const excluded = (el: Element | null): boolean => {
            for (let node = el; node && node !== document.body; node = node.parentElement) {
              const css = getComputedStyle(node);
              if (node.matches(`[aria-hidden='true'], ${deliberate}`)) return true;
              // It can be scrolled into view, or it says with an ellipsis that there is more.
              if (['auto', 'scroll'].includes(css.overflowX)) return true;
              if (css.textOverflow === 'ellipsis') return true;
              // Visually hidden text for screen readers.
              if (css.visibility === 'hidden' || (node as HTMLElement).offsetWidth === 1)
                return true;
            }
            return false;
          };
          const found = new Set<string>();
          const report = (box: DOMRect, el: Element | null, what: string) => {
            if (box.width > 0 && box.height > 0 && box.right > edge && !excluded(el))
              found.add(`"${what.trim().slice(0, 40)}" ends at ${Math.round(box.right)}`);
          };
          const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let node = texts.nextNode(); node; node = texts.nextNode()) {
            if (!node.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const box of range.getClientRects())
              report(box, node.parentElement, node.textContent);
          }
          for (const el of document.querySelectorAll('a, button, input, select, textarea'))
            report(el.getBoundingClientRect(), el, el.getAttribute('aria-label') ?? el.tagName);
          return [...found].slice(0, 5);
        }, DELIBERATE);
        if (cut.length > 0) problems.push(`${route} at ${width}px: ${cut.join(', ')}`);
      }
    }
    expect(problems).toEqual([]);
  });
}
