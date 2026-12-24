import { expect, type Page, test } from '@playwright/test';
import { BOX, CSS, expectContinuous, firstFrameAfter, set, stopAt, visible } from './interrupt';
import { mount } from './mount';

/** Each case of spec 031 beyond "the first frame is what was on screen". */
const LINEAR = 'moveDuration="1s" moveEasing="linear"';
const over = (page: Page) => page.mouse.move(130, 130);
const away = (page: Page) => page.mouse.move(600, 500);

/** The keyframes of whatever is animating the box now, without their timing members. */
const keyframes = (page: Page) =>
  page.locator(BOX).evaluate((el) =>
    el.getAnimations().flatMap((animation) =>
      (animation.effect as KeyframeEffect).getKeyframes().map((frame) => {
        const { offset, computedOffset, easing, composite, ...rest } = frame;
        void [offset, easing, composite];
        return { at: computedOffset, ...rest } as Record<string, string | number>;
      }),
    ),
  );
/** Ends what is animating the box. The library learns of it from an event, one frame later. */
const finish = async (page: Page) => {
  await page
    .locator(BOX)
    .evaluate((el) => el.getAnimations().forEach((animation) => animation.finish()));
  await expect.poll(() => page.locator(BOX).evaluate((el) => el.getAnimations().length)).toBe(0);
};
const computed = (page: Page, property: string) =>
  page
    .locator(BOX)
    .evaluate((el, name) => getComputedStyle(el)[name as 'width'] as string, property);
const inline = (page: Page) => page.locator(BOX).evaluate((el) => el.getAttribute('style') ?? '');

async function start(page: Page, template: string, css = CSS): Promise<void> {
  await mount(page, template, { css, state: { on: false } });
  await page.waitForTimeout(50);
}

test('leaving a gesture goes straight back to rest, without replaying the steps between', async ({
  page,
}) => {
  await start(page, `<div id="box" [moveWhileHover]="{ y: [0, 80, 40] }" ${LINEAR}></div>`);
  await over(page);
  await stopAt(page, 0.25);
  await firstFrameAfter(page, () => away(page));
  expect((await keyframes(page)).map((frame) => frame['translate'])).toEqual(['0px 40px', '0px']);
});

test('towards a state, the steps and their times are kept', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveVariants]="{ a: { x: 0 }, b: { x: 200 }, c: { x: [0, 300, 50] } }"
      [moveVariant]="s().step ?? 'a'" [moveTransition]="{ times: s().times }" ${LINEAR}></div>`,
  );
  await set(page, { step: 'b' });
  await stopAt(page, 0.5);
  await firstFrameAfter(page, () => set(page, { step: 'c', times: [0, 0.2, 1] }));
  const frames = await keyframes(page);
  expect(frames.map((frame) => frame['translate'])).toEqual(['100px', '300px', '50px']);
  expect(frames.map((frame) => frame.at)).toEqual([0, 0.2, 1]);
});

test('a property the new state does not name finishes its way', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveVariants]="{ a: { x: 0, opacity: 1 }, b: { x: 200, opacity: 0.2 }, c: { opacity: 1 } }"
      [moveVariant]="s().step ?? 'a'" ${LINEAR}></div>`,
  );
  await set(page, { step: 'b' });
  await stopAt(page, 0.5);
  const before = await visible(page);
  expectContinuous(before, await firstFrameAfter(page, () => set(page, { step: 'c' })));
  await finish(page);
  expect(await visible(page)).toMatchObject({ x: 200, opacity: 1 });
});

test('each property keeps its own timing', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveVariants]="{ a: { x: 0, opacity: 1 }, b: { x: 200, opacity: 0.2 } }"
      [moveVariant]="s().on ? 'b' : 'a'" [moveTransition]="{ x: { easing: 'ease-in' } }" ${LINEAR}></div>`,
  );
  await set(page, { on: true });
  await stopAt(page, 0.5);
  const before = await visible(page);
  expectContinuous(before, await firstFrameAfter(page, () => set(page, { on: false })));
  expect(await page.locator(BOX).evaluate((el) => el.getAnimations().length)).toBe(2);
});

test('hover and press on one element combine, whichever is interrupted', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveWhileHover]="{ y: [0, 40] }" [moveWhileTap]="{ scale: [1, 0.6] }" ${LINEAR}></div>`,
  );
  await over(page);
  await expect.poll(() => visible(page).then(({ y }) => y)).toBeGreaterThan(0);
  await page.mouse.down();
  await stopAt(page, 0.5);
  const before = await visible(page);
  expect(before).toMatchObject({ y: 20, scale: 0.8 });

  // Releasing touches the scale only, leaving touches the offset only.
  expectContinuous(before, await firstFrameAfter(page, () => page.mouse.up()));
  expectContinuous(before, await firstFrameAfter(page, () => away(page)));
  await finish(page);
  expect(await visible(page)).toMatchObject({ y: 0, scale: 1 });
});

test('an inline transform of the author stays as the base', async ({ page }) => {
  await start(
    page,
    `<div id="box" style="transform: translate(-50%, 10px) scale(1.5) rotate(20deg)"
      [moveWhileHover]="{ y: [0, 40], scale: [1, 2], rotate: [0, 50] }" ${LINEAR}></div>`,
  );
  const rest = await computed(page, 'transform');
  await over(page);
  await stopAt(page, 0.5);
  const numbers = (matrix: string) => matrix.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  const before = numbers(await computed(page, 'transform'));
  await firstFrameAfter(page, () => away(page));
  const after = numbers(await computed(page, 'transform'));
  after.forEach((value, i) => expect(value).toBeCloseTo(before[i], 1));
  await finish(page);
  numbers(await computed(page, 'transform')).forEach((value, i) =>
    expect(value).toBeCloseTo(numbers(rest)[i], 2),
  );
});

for (const [name, frames] of Object.entries({
  'a flipping card': '{ rotateY: [0, 180] }',
  'a card flipping over its horizontal edge': '{ rotateX: [0, 170] }',
  'a tilt with movement': '{ rotateX: [0, 40], rotateY: [0, 60], rotate: [0, 30], x: [0, 80] }',
})) {
  test(`${name} turns back from its angle`, async ({ page }) => {
    await start(page, `<div id="box" [moveWhileHover]="${frames}" ${LINEAR}></div>`);
    await over(page);
    await stopAt(page, 0.7);
    const matrix = () =>
      page.locator(BOX).evaluate((el) => {
        const { transform } = getComputedStyle(el);
        return [...new DOMMatrixReadOnly(transform).toFloat64Array()];
      });
    const before = await matrix();
    await firstFrameAfter(page, () => away(page));
    (await matrix()).forEach((value, i) => expect(value).toBeCloseTo(before[i], 2));
  });
}

test('percentages and mixed units continue from their pixels', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveVariants]="{ a: { x: 0, y: 0 }, b: { y: ['100%', '-20px'], x: [0, '50%'] } }"
      [moveVariant]="s().on ? 'b' : 'a'" ${LINEAR}></div>`,
    '#box { width: 60px; height: 60px; margin: 100px }',
  );
  await finish(page);
  await set(page, { on: true });
  await stopAt(page, 0.5);
  await firstFrameAfter(page, () => set(page, { on: false }));
  // Half of 100 % of 60 px plus half of −20 px; half of 50 %.
  expect((await keyframes(page))[0]['translate']).toBe('15px 20px');
});

test('any other CSS property continues too', async ({ page }) => {
  await start(
    page,
    `<div id="box" [moveWhileHover]="{ width: ['60px', '100px'], backgroundColor: ['rgb(0, 0, 0)', 'rgb(200, 0, 0)'], blur: [0, 8] }" ${LINEAR}></div>`,
  );
  await over(page);
  await stopAt(page, 0.5);
  await firstFrameAfter(page, () => away(page));
  expect((await keyframes(page))[0]).toMatchObject({
    width: '80px',
    backgroundColor: 'rgb(100, 0, 0)',
    filter: 'blur(4px)',
  });
});

test('a path drawn halfway is undrawn from there', async ({ page }) => {
  await start(
    page,
    `<svg width="200" height="200"><path id="box" d="M0 50 H100" stroke="black"
      [moveVariants]="{ a: { pathLength: 0 }, b: { pathLength: 1 } }" [moveVariant]="s().on ? 'b' : 'a'" ${LINEAR} /></svg>`,
    '',
  );
  await set(page, { on: true });
  await stopAt(page, 0.5);
  const before = parseFloat(await computed(page, 'strokeDasharray'));
  await firstFrameAfter(page, () => set(page, { on: false }));
  expect(before).toBeCloseTo(50, 0);
  expect(parseFloat(await computed(page, 'strokeDasharray'))).toBeCloseTo(before, 0);
});

test('with the reduced-motion fade, opacity continues and movement does not travel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(
    page,
    `<ng-container *movePresence="!s().on"><div id="box" moveLeave="fade-down" ${LINEAR}></div></ng-container>`,
    { css: CSS, state: { on: false }, config: { reducedMotion: 'fade' } },
  );
  // The fade lasts 150 ms: hold it from its first frame, or a slow machine finds it finished.
  await firstFrameAfter(page, () => set(page, { on: true }));
  await stopAt(page, 0.5);
  const before = await visible(page);
  expect(before.opacity).toBeCloseTo(0.5, 1);
  const after = await firstFrameAfter(page, () => set(page, { on: false }));
  expect(after.opacity).toBeCloseTo(before.opacity, 2);
  expect(after.y).toBe(0);
});

test.describe('shown again while leaving', () => {
  const LEAVE = `[moveLeave]="{ y: [0, 100], opacity: [1, 0] }" ${LINEAR}`;

  test('it ends at rest with the inline styles it had', async ({ page }) => {
    await start(
      page,
      `<ng-container *movePresence="!s().on"><div id="box" style="opacity: 0.8; color: red" ${LEAVE}></div></ng-container>`,
    );
    const style = await inline(page);
    await set(page, { on: true });
    await stopAt(page, 0.5);
    await firstFrameAfter(page, () => set(page, { on: false }));
    expect((await keyframes(page)).at(-1)).toMatchObject({ opacity: '0.8' });
    await finish(page);
    await expect.poll(() => inline(page)).toBe(style);
    expect(await visible(page)).toMatchObject({ y: 0, opacity: 0.8 });
  });

  test('it completes the entrance that closing had interrupted', async ({ page }) => {
    await start(
      page,
      `<ng-container *movePresence="s().on"><div id="box" [moveEnter]="{ x: [100, 20], opacity: [0, 1] }" ${LEAVE}></div></ng-container>`,
    );
    await set(page, { on: true });
    await stopAt(page, 0.5);
    await firstFrameAfter(page, () => set(page, { on: false }));
    const before = await visible(page);
    expectContinuous(before, await firstFrameAfter(page, () => set(page, { on: true })));
    await finish(page);
    expect(await visible(page)).toMatchObject({ x: 20, y: 0, opacity: 1 });
  });

  test('opening and closing repeatedly never jumps and always ends right', async ({ page }) => {
    await start(
      page,
      `<ng-container *movePresence="!s().on"><div id="box" [moveVariants]="{ shown: { y: 30, opacity: 1 }, gone: { y: 130, opacity: 0 } }"
        moveVariant="shown" moveExitVariant="gone" ${LINEAR}></div></ng-container>`,
    );
    await finish(page);
    await set(page, { on: true });
    for (const on of [false, true, false, true, false]) {
      await stopAt(page, 0.4);
      const before = await visible(page);
      expectContinuous(before, await firstFrameAfter(page, () => set(page, { on })));
    }
    await finish(page);
    expect(await visible(page)).toMatchObject({ y: 30, opacity: 1 });
  });

  test('an element that had already left while others were leaving comes back too', async ({
    page,
  }) => {
    await start(
      page,
      `<ng-container *movePresence="!s().on"><div id="box" [moveLeave]="{ opacity: [1, 0] }" moveDuration="50ms"></div>
        <p ${LEAVE}>Slower</p></ng-container>`,
    );
    await set(page, { on: true });
    await expect.poll(() => visible(page).then(({ opacity }) => opacity)).toBe(0);
    await set(page, { on: false });
    await expect.poll(() => visible(page).then(({ opacity }) => opacity)).toBe(1);
  });

  test('a new state while it returns starts from what is on screen', async ({ page }) => {
    await start(
      page,
      `<ng-container *movePresence="!s().on"><div id="box"
        [moveAnimation]="{ initial: { x: 0 }, animate: { x: s().x ?? 0 }, exit: { x: 200 } }" ${LINEAR}></div></ng-container>`,
    );
    await set(page, { on: true });
    await stopAt(page, 0.5);
    await firstFrameAfter(page, () => set(page, { on: false }));
    const before = await visible(page);
    expectContinuous(before, await firstFrameAfter(page, () => set(page, { x: -100 })));
    await finish(page);
    expect(await visible(page)).toMatchObject({ x: -100 });
  });
});
