import { expect, type Page, test } from '@playwright/test';
import { mount } from './mount';

/** Every directive that enters and leaves inside a `moveStagger`, on one row. */
const ROWS = {
  moveEnter: `moveEnter="fade-in" moveDuration="4s"`,
  move: `move="fade-in" moveDuration="4s"`,
  moveAnimation: `[moveAnimation]="{ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }"
    moveDuration="4s"`,
  moveVariants: `[moveVariants]="{ shown: { opacity: [0, 1] }, gone: { opacity: [1, 0] } }"
    moveVariant="shown" moveExitVariant="gone" moveDuration="4s"`,
};
type Directive = keyof typeof ROWS;

const LISTS = {
  '@for': (row: string) =>
    `@for (item of s().items; track item) { <li [id]="'r' + item" ${row}>{{ item }}</li> }`,
  '*movePresenceFor': (row: string) =>
    `<li *movePresenceFor="let item of s().items" [id]="'r' + item" ${row}>{{ item }}</li>`,
};

const list = (kind: keyof typeof LISTS, directive: Directive) => `
  <ul moveStagger moveStaggerStep="50ms" [moveStaggerDirection]="s().direction ?? 'first'">
    ${LISTS[kind](ROWS[directive])}
  </ul>`;

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const FORTY = range(1, 40);

/** Delay of the animation that is running on each of these rows. */
const delays = (page: Page, rows: number[]) =>
  page.evaluate(
    (ids) =>
      ids.map(
        (id) =>
          document.getElementById(`r${id}`)?.getAnimations().at(-1)?.effect?.getTiming().delay ??
          null,
      ),
    rows,
  );
const show = (page: Page, items: number[]) =>
  page.evaluate((next) => window.harness.set({ items: next }), items);
/** Rows at rest: what is on screen long before the next one arrives. */
const settle = (page: Page) =>
  page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));

for (const kind of Object.keys(LISTS) as (keyof typeof LISTS)[]) {
  for (const directive of Object.keys(ROWS) as Directive[]) {
    test(`${directive} in ${kind}: the first load cascades and a late row enters at once`, async ({
      page,
    }) => {
      await mount(page, list(kind, directive), { state: { items: FORTY } });
      await expect.poll(() => delays(page, FORTY)).toEqual(FORTY.map((_, i) => i * 50));
      await settle(page);

      await show(page, [...FORTY, 41]);
      await expect.poll(() => delays(page, [41]), 'at the end').toEqual([0]);
      await show(page, [42, ...FORTY, 41]);
      await expect.poll(() => delays(page, [42]), 'at the start').toEqual([0]);
      await show(page, [42, ...range(1, 20), 43, ...range(21, 40), 41]);
      await expect.poll(() => delays(page, [43]), 'in the middle').toEqual([0]);

      // Three together, apart from each other: a cascade of three.
      await show(page, [42, 44, ...range(1, 20), 43, 45, ...range(21, 40), 41, 46]);
      await expect.poll(() => delays(page, [44, 45, 46]), 'three at once').toEqual([0, 50, 100]);
    });
  }
}

for (const [direction, first, late] of [
  ['last', FORTY.map((_, i) => (39 - i) * 50), [100, 50, 0]],
  ['center', FORTY.map((_, i) => Math.abs(i - 19.5) * 50), [50, 0, 50]],
] as const) {
  test(`the direction "${direction}" is applied inside the group`, async ({ page }) => {
    await mount(page, list('@for', 'moveEnter'), { state: { items: FORTY, direction } });
    await expect.poll(() => delays(page, FORTY)).toEqual(first);
    await settle(page);
    await show(page, [...FORTY, 41, 42, 43]);
    await expect.poll(() => delays(page, [41, 42, 43])).toEqual(late);
  });
}

for (const directive of ['move', 'moveAnimation', 'moveVariants'] as const) {
  test(`${directive}: a row that leaves alone does not wait, and those that leave together cascade`, async ({
    page,
  }) => {
    await mount(page, list('*movePresenceFor', directive), { state: { items: FORTY } });
    await expect.poll(() => delays(page, [40])).toEqual([1950]);
    await settle(page);

    await show(page, range(1, 39));
    await expect.poll(() => delays(page, [40]), 'one row').toEqual([0]);
    await show(page, range(4, 39));
    await expect.poll(() => delays(page, [1, 2, 3]), 'three rows').toEqual([0, 50, 100]);
    await show(page, []);
    await expect
      .poll(() => delays(page, range(4, 39)), 'the whole list')
      .toEqual(range(4, 39).map((_, i) => i * 50));
  });

  test(`${directive}: rows that enter and leave in the same change are separate groups`, async ({
    page,
  }) => {
    await mount(page, list('*movePresenceFor', directive), { state: { items: [1, 2, 3] } });
    await expect.poll(() => delays(page, [3])).toEqual([100]);
    await settle(page);
    await show(page, [2, 4, 5]);
    await expect.poll(() => delays(page, [1, 3])).toEqual([0, 50]);
    await expect.poll(() => delays(page, [4, 5])).toEqual([0, 50]);
  });
}

test('moveDelay is kept, in and out', async ({ page }) => {
  await mount(
    page,
    `<ul moveStagger moveStaggerStep="50ms">
      <li *movePresenceFor="let item of s().items" [id]="'r' + item" move="fade-in"
        moveDelay="30ms" moveDuration="4s">{{ item }}</li>
    </ul>`,
    { state: { items: [1, 2, 3] } },
  );
  await expect.poll(() => delays(page, [1, 2, 3])).toEqual([30, 80, 130]);
  await settle(page);
  await show(page, [1, 2, 3, 4]);
  await expect.poll(() => delays(page, [4])).toEqual([30]);
  await show(page, [1, 2]);
  await expect.poll(() => delays(page, [3, 4])).toEqual([30, 80]);
});
