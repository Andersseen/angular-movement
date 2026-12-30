import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

async function open(page: Page, recipe: string) {
  await page.goto(`/docs/recipes/${recipe}`);
  await page.waitForSelector('app-root[data-hydrated="true"]');
  const demo = page.locator(`[data-doq-demo="recipe-${recipe}"]`);
  await expect(demo).toBeVisible();
  return demo;
}

for (const { recipe, opener, first } of [
  { recipe: 'dialog', opener: 'Delete project', first: 'Cancel' },
  { recipe: 'drawer', opener: 'Filters', first: 'Close filters' },
]) {
  test.describe(recipe, () => {
    test('opens as a modal, closes with Escape and gives the focus back at once', async ({
      page,
    }) => {
      const demo = await open(page, recipe);
      const button = demo.getByRole('button', { name: opener, exact: true });
      await button.focus();
      await page.keyboard.press('Enter');

      const dialog = demo.locator('dialog');
      await expect(dialog).toHaveCSS('opacity', '1');
      await expect(dialog.getByRole('button', { name: first })).toBeFocused();
      expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);

      await page.keyboard.press('Escape');
      await expect(button).toBeFocused();
      await expect(dialog).toHaveCount(0);
    });

    test('stays painted while it leaves, and opens again halfway', async ({ page }) => {
      const demo = await open(page, recipe);
      const button = demo.getByRole('button', { name: opener, exact: true });
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog = demo.locator('dialog');
      await expect(dialog).toHaveCSS('opacity', '1');

      const leaving = await dialog.evaluate(async (el: HTMLDialogElement) => {
        const box = () => el.getBoundingClientRect();
        el.close();
        const deadline = performance.now() + 2000;
        while (!el.inert && performance.now() < deadline) await new Promise(requestAnimationFrame);
        return { inert: el.inert, width: box().width, height: box().height };
      });
      expect(leaving.inert).toBe(true);
      expect(leaving.width).toBeGreaterThan(300);
      expect(leaving.height).toBeGreaterThan(300);

      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCSS('opacity', '1');
      expect(
        await dialog.evaluate((el: HTMLDialogElement) => el.matches(':modal') && !el.inert),
      ).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(button).toBeFocused();
    });

    test('a click outside closes it', async ({ page }) => {
      const demo = await open(page, recipe);
      await demo.getByRole('button', { name: opener, exact: true }).click();
      await expect(demo.locator('dialog')).toHaveCSS('opacity', '1');
      await page.mouse.click(5, 300);
      await expect(demo.locator('dialog')).toHaveCount(0);
    });
  });
}

test('accordion: one answer at a time, at the height of its text, out of the page when closed', async ({
  page,
}) => {
  const demo = await open(page, 'accordion');
  const refund = demo.getByRole('button', { name: 'Can I get a refund?' });
  const team = demo.getByRole('button', { name: 'Can I share it with my team?' });
  await expect(refund).toHaveAttribute('aria-expanded', 'true');

  await team.focus();
  await page.keyboard.press('Enter');
  await expect(team).toBeFocused();
  await expect(team).toHaveAttribute('aria-expanded', 'true');
  await expect(refund).toHaveAttribute('aria-expanded', 'false');
  await expect(demo.getByRole('region')).toHaveCount(1);
  const region = demo.getByRole('region', { name: 'Can I share it with my team?' });
  await expect
    .poll(() =>
      region.evaluate((el) => {
        const text = el.querySelector('p')!.getBoundingClientRect().height;
        return Math.round(el.getBoundingClientRect().height - text);
      }),
    )
    .toBe(0);

  await page.keyboard.press('Space');
  await expect(demo.getByRole('region')).toHaveCount(0);
});

test('toasts: announced, dismissed with the keyboard, three at most', async ({ page }) => {
  const demo = await open(page, 'toasts');
  const save = demo.getByRole('button', { name: 'Save', exact: true });
  const list = demo.getByRole('status');
  await expect(list).toHaveCount(1);

  await save.focus();
  await page.keyboard.press('Enter');
  await expect(save).toBeFocused();
  await expect(list).toContainText('Changes saved');

  await list.getByRole('button', { name: 'Dismiss: Changes saved' }).focus();
  await page.keyboard.press('Enter');
  await expect(save).toBeFocused();
  await expect(list.locator('.toast')).toHaveCount(0);

  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Enter');
  await expect(list.locator('.toast')).toHaveCount(3);
});

test('toasts: leave on their own, but not while someone is on them', async ({ page }) => {
  await page.clock.install();
  const demo = await open(page, 'toasts');
  await demo.getByRole('button', { name: 'Save', exact: true }).click();
  const toast = demo.locator('.toast');
  await expect(toast).toHaveCount(1);

  await toast.getByRole('button').focus();
  await page.clock.runFor(20_000);
  await expect(toast).toHaveCount(1);

  await demo.getByRole('button', { name: 'Save', exact: true }).focus();
  await page.clock.runFor(6000);
  await page.clock.resume();
  await expect(toast).toHaveCount(0);
});

test('list: adds, removes, announces and keeps the focus near', async ({ page }) => {
  const demo = await open(page, 'list');
  const rows = demo.getByRole('listitem');
  await expect(rows).toHaveCount(3);

  await demo.getByRole('textbox', { name: 'New task' }).fill('Call Marta');
  await page.keyboard.press('Enter');
  await expect(rows).toHaveCount(4);
  await expect(demo.getByRole('status')).toHaveText('Call Marta added. 4 tasks');

  await demo.getByRole('button', { name: 'Remove Book the room' }).focus();
  await page.keyboard.press('Enter');
  await expect(demo.getByRole('button', { name: 'Remove Send the invoice' })).toBeFocused();
  await expect(demo.getByRole('status')).toHaveText('Book the room removed. 3 tasks');
  await expect(rows).toHaveCount(3);

  for (let left = 2; left >= 0; left -= 1) {
    await page.keyboard.press('Enter');
    await expect(rows).toHaveCount(left);
    if (left) await expect(rows.getByRole('button').nth(0)).toBeVisible();
  }
  await expect(demo.getByRole('textbox', { name: 'New task' })).toBeFocused();
});

test('with reduced motion, the drawer fades at its place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const demo = await open(page, 'drawer');
  await demo.getByRole('button', { name: 'Filters', exact: true }).click();
  const drawer = demo.locator('.drawer');
  const offsets = await drawer.evaluate(async (el) => {
    const seen = new Set<number>();
    for (let i = 0; i < 12; i += 1) {
      seen.add(Math.round(innerWidth - el.getBoundingClientRect().right));
      await new Promise(requestAnimationFrame);
    }
    return [...seen];
  });
  expect(offsets).toEqual([0]);
});

for (const { recipe, press } of [
  { recipe: 'dialog', press: 'Delete project' },
  { recipe: 'drawer', press: 'Filters' },
  { recipe: 'accordion', press: 'Are updates included?' },
  { recipe: 'toasts', press: 'Save' },
  { recipe: 'list', press: 'Remove Book the room' },
]) {
  test(`${recipe}: axe finds nothing while it is in use`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const demo = await open(page, recipe);
    await demo.getByRole('button', { name: press, exact: true }).click();
    // The fade that replaces the movement lasts 150 ms; contrast is measured after it.
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().length), { timeout: 5000 })
      .toBe(0);
    const { violations } = await new AxeBuilder({ page })
      .include(`[data-doq-demo="recipe-${recipe}"]`)
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  });
}
