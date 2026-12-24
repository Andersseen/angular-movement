import { type Page, test } from '@playwright/test';
import { BOX, CSS, expectContinuous, firstFrameAfter, set, stopAt, visible } from './interrupt';
import { mount } from './mount';

/**
 * Interrupting a running animation must continue from what is on screen. Each case is stopped at an
 * exact point of its timeline, interrupted, and read again on the first frame of what replaces it.
 */
const TIMINGS = {
  linear: 'moveDuration="1s" moveEasing="linear"',
  spring: '[moveSpring]="{ stiffness: 100, damping: 10 }"',
};

interface Case {
  template: (timing: string) => string;
  start: (page: Page) => Promise<void>;
  interrupt: (page: Page) => Promise<void>;
}
const away = (page: Page) => page.mouse.move(600, 500);
const over = (page: Page) => page.mouse.move(130, 130);

const CASES: Record<string, Case> = {
  moveVariants: {
    template: (timing) =>
      `<div id="box" [moveVariants]="{ a: { x: 0, opacity: 1 }, b: { x: 200, opacity: 0.2 } }" [moveVariant]="s().on ? 'b' : 'a'" ${timing}></div>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
  moveAnimation: {
    template: (timing) =>
      `<div id="box" [moveAnimation]="{ initial: { x: 0, opacity: 1 }, animate: s().on ? { x: 200, opacity: 0.2 } : { x: 0, opacity: 1 } }" ${timing}></div>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
  moveWhileHover: {
    template: (timing) =>
      `<div id="box" [moveWhileHover]="{ y: [0, 40], opacity: [1, 0.5] }" ${timing}></div>`,
    start: over,
    interrupt: away,
  },
  moveWhileTap: {
    template: (timing) =>
      `<div id="box" [moveWhileTap]="{ scale: [1, 0.6], opacity: [1, 0.5] }" ${timing}></div>`,
    start: async (page) => {
      await over(page);
      await page.mouse.down();
    },
    interrupt: (page) => page.mouse.up(),
  },
  moveWhileFocus: {
    template: (timing) =>
      `<button id="box" [moveWhileFocus]="{ y: [0, 40], opacity: [1, 0.5] }" ${timing}></button>`,
    start: (page) => page.locator(BOX).focus(),
    interrupt: (page) => page.locator(BOX).blur(),
  },
  '*movePresence with moveLeave': {
    template: (timing) =>
      `<ng-container *movePresence="!s().on"><div id="box" [moveLeave]="{ y: [0, 100], opacity: [1, 0] }" ${timing}></div></ng-container>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
  '*movePresenceFor with moveLeave': {
    template: (timing) =>
      `<div id="box" *movePresenceFor="let i of s().on ? [] : [1]" [moveLeave]="{ y: [0, 100], opacity: [1, 0] }" ${timing}></div>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
  'closing while moveEnter runs': {
    template: (timing) =>
      `<ng-container *movePresence="s().on"><div id="box" [moveEnter]="{ y: [100, 0], opacity: [0, 1] }" [moveLeave]="{ y: [0, 100], opacity: [1, 0] }" ${timing}></div></ng-container>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
  'closing while [move] runs': {
    template: (timing) =>
      `<ng-container *movePresence="s().on"><div id="box" move="fade-up" ${timing}></div></ng-container>`,
    start: (page) => set(page, { on: true }),
    interrupt: (page) => set(page, { on: false }),
  },
};

for (const [name, { template, start, interrupt }] of Object.entries(CASES)) {
  for (const [kind, timing] of Object.entries(TIMINGS)) {
    for (const progress of [0.25, 0.5, 0.75]) {
      test(`${name} (${kind}) continues from ${progress * 100}%`, async ({ page }) => {
        await mount(page, template(timing), { css: CSS, state: { on: false } });
        await page.waitForTimeout(50);
        await start(page);
        // Only the interrupted run matters, not an entrance that has just ended.
        await stopAt(page, progress);
        const before = await visible(page);
        const after = await firstFrameAfter(page, () => interrupt(page));
        expectContinuous(before, after);
      });
    }
  }
}
