import { expect, type Page, test } from '@playwright/test';
import { waitForHydration } from './hydration';

const active = (page: Page) =>
  page
    .locator('app-use-cases .bento-tile.is-on h3')
    .allTextContents()
    .then((titles) => titles.map((title) => title.trim()));

const centre = (page: Page, title: string) =>
  page
    .locator('app-use-cases .bento-tile', { has: page.getByRole('heading', { name: title }) })
    .evaluate((tile) => tile.scrollIntoView({ block: 'center', behavior: 'instant' }));

/** `(hover: none)` cannot be emulated in every engine, so the answer is replaced. */
const withoutHover = (page: Page) =>
  page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      original(query === '(hover: none)' ? 'all' : query === '(hover: hover)' ? 'not all' : query);
  });

test('without hover, each thumbnail plays when it is on screen, one at a time', async ({
  page,
}) => {
  await withoutHover(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForHydration(page);

  await centre(page, 'Modals and drawers');
  await expect.poll(() => active(page)).toEqual(['Modals and drawers']);
  const drawer = page.locator('.mini-drawer');
  await expect
    .poll(() =>
      drawer.evaluate(
        (el) => el.parentElement!.getBoundingClientRect().right - el.getBoundingClientRect().right,
      ),
    )
    .toBeCloseTo(1, 0);

  await centre(page, 'Animated lists');
  await expect.poll(() => active(page)).toEqual(['Animated lists']);
  await expect(page.locator('.mini-row.is-new')).toHaveCSS('opacity', '1');
});

test('two thumbnails on the same row of a tablet take turns', async ({ page }) => {
  await withoutHover(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await waitForHydration(page);
  await centre(page, 'Animated lists');

  const seen = new Set<string>();
  await expect
    .poll(
      async () => {
        const titles = await active(page);
        expect(titles.length).toBeLessThanOrEqual(1);
        titles.forEach((title) => seen.add(title));
        return seen.size;
      },
      { timeout: 10_000 },
    )
    .toBe(2);
});

test('with a mouse, a thumbnail plays while it is hovered', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  await centre(page, 'Reactive state');
  await page.locator('.mini-setting').hover();
  await expect.poll(() => active(page)).toEqual(['Reactive state']);
  await expect(page.locator('.mini-toast')).toHaveCSS('opacity', '1');
  await page.mouse.move(0, 0);
  await expect.poll(() => active(page)).toEqual([]);
});

test('with reduced motion every thumbnail shows its final state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await waitForHydration(page);
  await expect(page.locator('.mini-row.is-new')).toHaveCSS('opacity', '1');
  await expect(page.locator('.mini-toast')).toHaveCSS('opacity', '1');
  await expect(page.locator('.mini-svg circle')).toHaveCSS('opacity', '1');
  expect(await active(page)).toEqual([]);
});

test('the whole first column fits in a 1440 × 900 window', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  await expect(page.locator('app-hero').getByText('MIT licensed')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.hero-stats')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.hero-stats')).toContainText('one directive, gzip');
});
