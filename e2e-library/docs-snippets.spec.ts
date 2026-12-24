import { expect, type Page, test } from '@playwright/test';
import { mountSnippet } from './mount';

/**
 * Runs the examples the guides show. `pnpm docs:snippets` proves they compile; these prove that
 * something moves when a reader pastes them.
 */

/** Records every animation started on the page, from before the example is mounted. */
async function recordAnimations(page: Page): Promise<() => Promise<Started[]>> {
  await page.evaluate(() => {
    const started: Started[] = ((window as unknown as { started: Started[] }).started = []);
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const timing = options as KeyframeAnimationOptions;
      started.push({
        text: this.textContent!.trim(),
        delay: Number(timing.delay ?? 0),
        duration: Number(timing.duration),
      });
      return animate.call(this, frames, options);
    };
  });
  return () => page.evaluate(() => (window as unknown as { started: Started[] }).started);
}
interface Started {
  text: string;
  delay: number;
  duration: number;
}

/** Mounts with recording in place: scripts added by `mountSnippet` run after this one. */
async function run(page: Page, name: string): Promise<() => Promise<Started[]>> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const read = await recordAnimations(page);
  await mountSnippet(page, name);
  return async () => {
    expect(errors).toEqual([]);
    return read();
  };
}

const click = (page: Page) => page.getByRole('button').click();
const setSignal = (page: Page, field: string, value: unknown) =>
  page.evaluate(
    ([f, v]) => (window.harness.instance[f as string] as { set(x: unknown): void }).set(v),
    [field, value],
  );

for (const [name, step] of [
  ['Features', 80],
  ['Sections', 100],
] as const) {
  test(`stagger: ${name} cascades`, async ({ page }) => {
    const started = await run(page, name);
    await expect
      .poll(async () => (await started()).map((a) => a.delay))
      .toEqual([0, step, 2 * step]);
  });
}

test('stagger: the README grid cascades', async ({ page }) => {
  const started = await run(page, 'Grid');
  await expect.poll(async () => (await started()).length).toBe(1);
  await setSignal(page, 'items', [
    { id: 2, label: 'Two' },
    { id: 3, label: 'Three' },
    { id: 4, label: 'Four' },
  ]);
  await expect
    .poll(async () => (await started()).slice(1).map((a) => a.delay))
    .toEqual([0, 80, 160]);
});

test('text: Headline animates every character and every word', async ({ page }) => {
  const started = await run(page, 'Headline');
  await expect
    .poll(async () => (await started()).map((a) => a.text).join(' '))
    .toContain('Split by words when the text is longer than a headline.');
  expect((await started()).filter((a) => a.text.length === 1).length).toBeGreaterThan(20);
});

test('presence: Panel enters and leaves before it is removed', async ({ page }) => {
  const started = await run(page, 'Panel');
  const aside = page.locator('aside');
  await expect.poll(async () => (await started()).length).toBe(1);
  await setSignal(page, 'open', false);
  await expect.poll(async () => (await started()).length).toBe(2);
  await expect(aside).toHaveCount(0);
});

test('presence: Details enters and leaves from its button', async ({ page }) => {
  const started = await run(page, 'Details');
  await click(page);
  await expect(page.locator('aside')).toBeVisible();
  await expect.poll(async () => (await started()).length).toBe(1);
  await click(page);
  await expect(page.locator('aside')).toHaveCount(0);
  expect((await started()).length).toBe(2);
});

test('presence: Rows animates an added and a removed row', async ({ page }) => {
  const started = await run(page, 'Rows');
  await expect.poll(async () => (await started()).map((a) => a.text)).toEqual(['First']);
  await setSignal(page, 'rows', [{ id: 2, name: 'Second' }]);
  await expect(page.locator('li')).toHaveText(['Second']);
  expect((await started()).map((a) => a.text).sort()).toEqual(['First', 'First', 'Second']);
});

test('variants: CardState animates to the new state on each click', async ({ page }) => {
  await run(page, 'CardState');
  const card = page.locator('div', { hasText: 'Card' });
  const opacity = () => card.evaluate((el) => getComputedStyle(el).opacity);
  await click(page);
  await expect.poll(opacity).toBe('1');
  await click(page);
  await expect.poll(opacity).toBe('0.6');
});

test('variants: Selectable animates between its named states', async ({ page }) => {
  const started = await run(page, 'Selectable');
  const before = (await started()).length;
  await setSignal(page, 'selected', true);
  await expect.poll(async () => (await started()).length).toBeGreaterThan(before);
  await expect
    .poll(() =>
      page.locator('div', { hasText: 'Card' }).evaluate((el) => getComputedStyle(el).rotate),
    )
    .toBe('4deg');
});
