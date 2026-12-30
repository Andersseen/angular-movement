import { expect, type Page, test } from '@playwright/test';

async function openSearch(page: Page, path: string) {
  await page.goto(path);
  await page.waitForSelector('app-root[data-hydrated="true"]');
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  return dialog;
}

for (const path of ['/', '/demos/hover', '/docs/introduction']) {
  test(`${path}: a search for what someone builds leads to its recipe`, async ({ page }) => {
    const dialog = await openSearch(page, path);
    for (const [query, recipe] of [
      ['modal', 'dialog'],
      ['dialog', 'dialog'],
      ['drawer', 'drawer'],
      ['accordion', 'accordion'],
      ['toast', 'toasts'],
      ['notification', 'toasts'],
      ['list', 'list'],
    ]) {
      await dialog.getByRole('searchbox').fill(query);
      await expect(dialog.getByRole('link').first(), query).toHaveAttribute(
        'href',
        new RegExp(`^/docs/recipes/${recipe}(#|$)`),
      );
    }
    // The reference weighs less, but a name still finds its page.
    for (const [name, page_] of [
      ['MoveEnterDirective', 'move-enter-directive'],
      ['injectMotionScope', 'inject-motion-scope'],
    ]) {
      await dialog.getByRole('searchbox').fill(name);
      await expect(dialog.locator(`a[href^="/docs/reference/${page_}"]`).first()).toBeVisible();
    }
  });
}

test('the home search follows a result with the keyboard and closes with Escape', async ({
  page,
}) => {
  const dialog = await openSearch(page, '/');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Search the documentation' }).click();
  await dialog.getByRole('searchbox').fill('accordion');
  await expect(dialog.getByRole('link').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(dialog.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/docs\/recipes\/accordion/);
});

test.describe('without hover', () => {
  test.use({ hasTouch: true });
  test('the shortcut is not shown', async ({ page, browserName }) => {
    test.skip(
      browserName === 'firefox',
      'Playwright cannot emulate a touch-only device in Firefox',
    );
    await page.addInitScript(() => undefined);
    const session = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    await session?.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'hover', value: 'none' }],
    });
    for (const path of ['/', '/docs/introduction']) {
      await page.goto(path);
      const hint = page.locator('.site-search kbd, .doq-search-trigger kbd').first();
      await expect(hint).toBeAttached();
      if (await page.evaluate(() => matchMedia('(hover: none)').matches))
        await expect(hint).toBeHidden();
    }
  });
});

test('/docs has a heading for each group', async ({ page }) => {
  await page.goto('/docs');
  await expect(page.locator('main section h2')).toHaveText([
    'Start here',
    'Recipes',
    'Guides',
    'Concepts',
    'Adopt',
    'Reference',
  ]);
  const recipes = page.getByRole('region', { name: 'Recipes' });
  await expect(recipes.getByRole('link')).toHaveCount(5);
});
