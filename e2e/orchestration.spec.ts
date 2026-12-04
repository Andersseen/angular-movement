import { expect, test, type Page } from '@playwright/test';
import { waitForHydration } from './hydration';

/**
 * Scoped motion orchestration (spec 025). State and lifecycle assertions only: which stage was
 * reached, what the application committed, and whether anything is still animating.
 *
 * Clicks are dispatched in the page so that interrupting a moving element does not wait for it to
 * become stable. Runs on all three engines.
 */

const press = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => (el as HTMLElement).click());

/** Animations still running inside the two workflows (the site's own chrome is not counted). */
const running = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('app-details-workflow, app-command-palette')).reduce(
      (total, host) =>
        total +
        host
          .getAnimations({ subtree: true })
          .filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length,
      0,
    ),
  );

const opacities = (page: Page, id: string) =>
  page.getByTestId(id).evaluateAll((els) => els.map((el) => getComputedStyle(el).opacity));

test.describe('motion scope', () => {
  let errors: string[];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/demos/orchestration');
    await waitForHydration(page);
  });

  test.afterEach(() => expect(errors).toEqual([]));

  test('runs the sequence and parallel barrier to completion', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await expect(page.getByTestId('wf-phase')).toHaveText('opening');
    await expect(page.getByTestId('wf-phase')).toHaveText('open');
    expect(await running(page)).toBe(0);
    expect(await opacities(page, 'wf-card')).toEqual(['1', '1', '1']);
  });

  test('a close during the entrance never reaches the open stage', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await press(page, 'wf-close');
    await expect(page.getByTestId('wf-phase')).toHaveText('closed');
    await expect.poll(() => running(page)).toBe(0);
    await expect(page.getByTestId('wf-phase')).toHaveText('closed');
  });

  test('a successful save commits once and closes', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await press(page, 'wf-save');
    await expect(page.getByTestId('wf-committed')).toHaveText('Revenue');
    await expect(page.getByTestId('wf-phase')).toHaveText('closed');
  });

  test('a failed save keeps the panel open and commits nothing', async ({ page }) => {
    await press(page, 'wf-open-Errors');
    await press(page, 'wf-save');
    await expect(page.getByTestId('wf-save-state')).toHaveText('failed');
    await expect(page.getByTestId('wf-phase')).toHaveText('open');
    await expect(page.getByTestId('wf-committed')).toHaveText('');
  });

  test('switching or cancelling before the answer discards the stale save', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await press(page, 'wf-save');
    await press(page, 'wf-open-Latency');
    await expect(page.getByTestId('wf-phase')).toHaveText('open');
    await press(page, 'wf-save');
    await press(page, 'wf-cancel');
    // A third save outlives both discarded ones, so their answers have had time to arrive.
    await press(page, 'wf-open-Errors');
    await press(page, 'wf-save');
    await expect(page.getByTestId('wf-save-state')).toHaveText('failed');
    await expect(page.getByTestId('wf-committed')).toHaveText('');
  });

  test('rapid repeated state changes settle on the last one', async ({ page }) => {
    for (let i = 0; i < 4; i += 1) {
      for (const name of ['Revenue', 'Latency', 'Errors']) await press(page, `wf-open-${name}`);
      await press(page, 'wf-close');
    }
    await press(page, 'wf-open-Latency');
    await expect(page.getByTestId('wf-phase')).toHaveText('open');
    await expect.poll(() => running(page)).toBe(0);
    expect(await opacities(page, 'wf-panel')).toEqual(['1']);
    expect(await opacities(page, 'wf-card')).toEqual(['1', '1', '1']);
  });

  test('palette reverses mid-entrance and reports why', async ({ page }) => {
    for (let i = 0; i < 7; i += 1) await press(page, 'palette-toggle');
    await expect(page.getByTestId('palette-result')).toHaveText(/completed|cancelled: superseded/);
    await expect(page.getByTestId('palette-state')).toHaveText('open');
    await expect(page.getByTestId('palette-result')).toHaveText('completed');
    await press(page, 'palette-toggle');
    await expect(page.getByTestId('palette-state')).toHaveText('closed');
    await expect.poll(() => running(page)).toBe(0);
  });

  test('destroying the components mid-run leaves nothing behind', async ({ page }) => {
    for (let i = 0; i < 5; i += 1) {
      await press(page, 'wf-open-Revenue');
      await press(page, 'wf-save');
      await press(page, 'palette-toggle');
      await press(page, 'orchestration-mount');
      await expect(page.getByTestId('wf-panel')).toHaveCount(0);
      await press(page, 'orchestration-mount');
      await expect(page.getByTestId('wf-phase')).toHaveText('closed');
    }
    expect(await running(page)).toBe(0);
  });

  test('leaving the route mid-run throws nothing', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await press(page, 'wf-save');
    await page.locator('.demo-sidebar a[href="/demos/enter"]').evaluate((el) => {
      (el as HTMLElement).click();
    });
    await expect(page).toHaveURL(/\/demos\/enter$/);
    await expect(page.getByTestId('wf-panel')).toHaveCount(0);
  });

  test('reduced motion runs every stage without animating', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await press(page, 'palette-toggle');
    await expect(page.getByTestId('palette-result')).toHaveText('completed');
    expect(await running(page)).toBe(0);
    await press(page, 'wf-open-Revenue');
    await press(page, 'wf-save');
    await expect(page.getByTestId('wf-committed')).toHaveText('Revenue');
    await expect(page.getByTestId('wf-phase')).toHaveText('closed');
  });

  test('a preference change applies from the next run', async ({ page }) => {
    await press(page, 'wf-open-Revenue');
    await expect(page.getByTestId('wf-phase')).toHaveText('open');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await press(page, 'wf-close');
    await expect(page.getByTestId('wf-phase')).toHaveText('closed');
    expect(await running(page)).toBe(0);
  });
});
