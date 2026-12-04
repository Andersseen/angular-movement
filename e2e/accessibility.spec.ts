import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { DEMO_ROUTES, DOCS_ROUTES } from './routes';

/**
 * Regressions for the independent audit (AM-007). axe finds rule violations; it does not establish
 * WCAG conformance, and no screen reader or voice control is exercised here.
 */
const RULES = ['label-content-name-mismatch', 'scrollable-region-focusable'];

test.describe('names and scroll regions on every demo and docs route', () => {
  const paths = [...DEMO_ROUTES.map((r) => `/demos/${r}`), ...DOCS_ROUTES.map((r) => r.path)];
  test.use({ viewport: { width: 390, height: 800 }, contextOptions: { reducedMotion: 'reduce' } });

  for (const path of paths) {
    test(path, async ({ page }) => {
      await page.goto(path);
      await page.waitForSelector('app-root[data-hydrated="true"]');
      const results = await new AxeBuilder({ page })
        .options({ rules: Object.fromEntries(RULES.map((id) => [id, { enabled: true }])) })
        .withRules(RULES)
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
});

test('demo toggles: named by their visible label, state in aria-pressed, keyboard operable', async ({
  page,
}) => {
  await page.goto('/demos/drag');
  await page.waitForSelector('app-root[data-hydrated="true"]');
  const toggle = page.getByRole('button', { name: 'Momentum', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  expect(await toggle.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
});

test('docs playground code can be focused and scrolled from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/docs/guides/presence');
  const pre = page.locator('[id^="doq-playground"] pre').first();
  await expect(pre).toHaveAttribute('tabindex', '0');
  await pre.focus();
  expect(await pre.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => pre.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test('light theme: the homepage stability badges meet contrast on a phone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'light'));
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await page.waitForSelector('app-root[data-hydrated="true"]');
  const badges = page.locator('volt-badge[variant="success"]:visible');
  await badges.first().scrollIntoViewIfNeeded();
  const results = await new AxeBuilder({ page })
    .include('volt-badge[variant="success"]')
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});
