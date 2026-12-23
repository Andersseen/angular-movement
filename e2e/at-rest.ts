import { expect, type Locator } from '@playwright/test';

/** Waits until the element stops moving on screen, whether a scroll or an animation is carrying it. */
export async function atRest(locator: Locator): Promise<void> {
  await expect
    .poll(() =>
      locator.evaluate(async (el) => {
        const { top } = el.getBoundingClientRect();
        // Longer than the gap between two scroll steps on a busy machine.
        await new Promise((resolve) => setTimeout(resolve, 200));
        return Math.abs(el.getBoundingClientRect().top - top) < 0.5;
      }),
    )
    .toBe(true);
}
