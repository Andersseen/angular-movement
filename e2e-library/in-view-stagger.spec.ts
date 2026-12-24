import { expect, type Page, test } from '@playwright/test';
import { mount } from './mount';

const LIST = `
  <ul moveStagger moveStaggerStep="80ms" [moveStaggerDirection]="s().direction ?? 'first'">
    @for (item of s().items; track item) {
      <li moveInView="fade-in" moveDuration="4s" [moveDelay]="s().delay ?? 0"
        [moveInViewOnce]="s().once ?? true">{{ item }}</li>
    }
  </ul>`;
const CSS = 'ul { margin: 0; padding: 0 } li { height: 60px; list-style: none }';

/** The delay of each item's running entrance, `null` while it waits to be seen. */
const delays = (page: Page) =>
  page
    .locator('li')
    .evaluateAll((items) =>
      items.map((el) => el.getAnimations()[0]?.effect?.getTiming().delay ?? null),
    );

for (const [direction, expected] of [
  ['first', [0, 80, 160]],
  ['last', [160, 80, 0]],
  ['center', [80, 0, 80]],
] as const) {
  test(`children that appear together cascade: ${direction}`, async ({ page }) => {
    await mount(page, LIST, { css: CSS, state: { items: [1, 2, 3], direction } });
    await expect.poll(() => delays(page)).toEqual(expected);
    // One group starts on one frame, so the delays are what separates the children on screen.
    const starts = await page
      .locator('li')
      .evaluateAll((items) => items.map((el) => el.getAnimations()[0].startTime));
    expect(new Set(starts).size).toBe(1);
  });
}

test('the stagger is added to moveDelay', async ({ page }) => {
  await mount(page, LIST, { css: CSS, state: { items: [1, 2, 3], delay: 100 } });
  await expect.poll(() => delays(page)).toEqual([100, 180, 260]);
});

test('a late child starts its own group instead of waiting for the whole list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 400, height: 170 });
  await mount(page, LIST, { css: CSS, state: { items: Array.from({ length: 20 }, (_, i) => i) } });
  await expect.poll(async () => (await delays(page)).slice(0, 3)).toEqual([0, 80, 160]);

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => (await delays(page)).slice(17)).toEqual([0, 80, 160]);
  expect((await delays(page)).slice(5, 15)).toEqual(Array(10).fill(null));
});

test('moveInViewOnce="false" cascades again on every pass', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 170 });
  await mount(page, `${LIST}<div style="height: 2000px"></div>`, {
    css: CSS,
    state: { items: [1, 2, 3], once: false },
  });
  await expect.poll(() => delays(page)).toEqual([0, 80, 160]);
  await page.evaluate(() => scrollTo(0, 1500));
  await expect.poll(() => delays(page)).toEqual([null, null, null]);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => delays(page)).toEqual([0, 80, 160]);
});

test('a child destroyed while its group forms leaves no gap and does not play', async ({
  page,
}) => {
  await mount(page, LIST, { css: CSS, state: { items: [1, 2, 3] } });
  await expect.poll(() => delays(page)).toEqual([0, 80, 160]);
  await page.evaluate(() => window.harness.set({ items: [4, 5] }));
  await expect.poll(() => delays(page)).toEqual([0, 80]);
});
