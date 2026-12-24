import { expect, type Page } from '@playwright/test';

export interface Visible {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

export const BOX = '#box';
export const CSS = `${BOX} { width: 60px; height: 60px; margin: 100px; background: teal }`;

export async function visible(page: Page): Promise<Visible> {
  return page.locator(BOX).evaluate((el) => {
    // Layout rects would round; the used values of each channel do not.
    const css = getComputedStyle(el);
    const numbers = (value: string) => (value === 'none' ? [] : value.split(' ').map(parseFloat));
    const matrix = new DOMMatrixReadOnly(css.transform === 'none' ? undefined : css.transform);
    const [x = 0, y = 0] = numbers(css.translate);
    const [scale = 1] = numbers(css.scale);
    return {
      x: x + matrix.m41,
      y: y + matrix.m42,
      scale: scale * matrix.a,
      opacity: Number(css.opacity),
    };
  });
}

/** Stops everything running on the box at `progress` of its timeline. */
export async function stopAt(page: Page, progress: number): Promise<void> {
  await expect.poll(() => running(page)).toBeGreaterThan(0);
  await page.locator(BOX).evaluate((el, at) => {
    for (const animation of el.getAnimations()) {
      animation.pause();
      animation.currentTime = Number(animation.effect!.getComputedTiming().endTime) * at;
      (animation as Animation & { old?: boolean }).old = true;
    }
  }, progress);
}
const running = (page: Page) => page.locator(BOX).evaluate((el) => el.getAnimations().length);

/** Runs `interrupt` and holds whatever it starts on its first frame. */
export async function firstFrameAfter(
  page: Page,
  interrupt: () => Promise<void>,
): Promise<Visible> {
  await page.evaluate(() => {
    delete document.documentElement.dataset['restarted'];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      animation.pause();
      animation.currentTime = 0;
      document.documentElement.dataset['restarted'] = 'true';
      return animation;
    };
  });
  await interrupt();
  await page.waitForFunction(
    () =>
      document.documentElement.dataset['restarted'] === 'true' ||
      document.querySelector('#box')!.getAnimations().length === 0,
  );
  return visible(page);
}

export function expectContinuous(before: Visible, after: Visible): void {
  for (const key of ['x', 'y'] as const)
    expect(
      Math.abs(after[key] - before[key]),
      `${key}: ${before[key]} → ${after[key]}`,
    ).toBeLessThan(0.5);
  for (const key of ['scale', 'opacity'] as const)
    expect(
      Math.abs(after[key] - before[key]),
      `${key}: ${before[key]} → ${after[key]}`,
    ).toBeLessThan(0.01);
}

export const set = (page: Page, state: Record<string, unknown>) =>
  page.evaluate((next) => window.harness.set(next), state);
