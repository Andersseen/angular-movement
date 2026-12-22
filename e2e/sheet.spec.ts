import { expect, type Page, test } from '@playwright/test';
import { waitForHydration } from './hydration';

/** The sheet's vertical offset from its open position, read from what is rendered. */
function offset(page: Page): Promise<number> {
  return page
    .getByTestId('sheet')
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f);
}

async function handle(page: Page): Promise<{ x: number; y: number }> {
  await page.getByTestId('sheet').scrollIntoViewIfNeeded();
  const box = (await page.getByTestId('sheet').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + 12 };
}

async function flick(page: Page, dy: number): Promise<void> {
  const from = await handle(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + dy, { steps: 4 });
  await page.mouse.up();
}

test.describe('fluid bottom sheet', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/demos/sheet');
    await waitForHydration(page);
  });

  test('a flick dismisses it and the button brings it back', async ({ page }) => {
    await flick(page, 80);
    await expect.poll(() => offset(page)).toBeCloseTo(200, 0);
    await expect(page.getByTestId('sheet-state')).toHaveText('Closed');

    await page.getByTestId('sheet-open').click();
    await expect.poll(() => offset(page)).toBeCloseTo(0, 0);
  });

  test('Escape closes it, and a drag afterwards follows the pointer', async ({ page }) => {
    await page.keyboard.press('Escape');
    await expect.poll(() => offset(page)).toBeCloseTo(200, 0);

    const from = await handle(page);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 120, { steps: 6 });
    expect(await offset(page)).toBeCloseTo(80, 0);
    await page.mouse.up();
  });

  test('it can be reversed and caught mid-flight without jumping', async ({ page }) => {
    await page.getByTestId('sheet-close').click();
    await expect.poll(() => offset(page)).toBeGreaterThan(20);
    const before = await offset(page);
    await page.getByTestId('sheet-open').click();
    // Redirected, not restarted: it does not snap to either end.
    const after = await offset(page);
    expect(Math.abs(after - before)).toBeLessThan(120);
    await expect.poll(() => offset(page)).toBeCloseTo(0, 0);
  });
});

test('a vertical touch scroll that starts on moveDrag="x" scrolls the page', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'synthesized touch drags need the Chromium CDP');

  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/demos/drag');
  await waitForHydration(page);
  await page.locator('#axis').selectOption('x');
  const card = page.getByTestId('drag-card');
  await expect
    .poll(() => card.evaluate((el) => (el as HTMLElement).style.touchAction))
    .toBe('pan-y');
  await card.scrollIntoViewIfNeeded();

  const box = (await card.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const before = await page.evaluate(() => window.scrollY);
  const direction = before > 150 ? 1 : -1;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 10; step += 1) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x, y: y + direction * step * 12 }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await expect
    .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before))
    .toBeGreaterThan(20);
});
