import { expect, type Page, test } from '@playwright/test';
import { set } from './interrupt';
import { mount } from './mount';

/** While something leaves it is still painted, but it is no longer there for the visitor. */
const SLOW = 'moveLeave="fade-down" moveDuration="60s"';
const BUTTONS = '<button id="save">Save</button><button id="more">More</button>';

const TEMPLATES = {
  movePresence: `<button id="open">Menu</button>
    <section *movePresence="s().open" ${SLOW}>${BUTTONS}</section>
    <button id="next">Next</button>`,
  movePresenceFor: `<button id="open">Menu</button>
    <ng-container *movePresenceFor="let row of s().open ? [1] : []"><section ${SLOW}>${BUTTONS}</section></ng-container>
    <button id="next">Next</button>`,
};

const focused = (page: Page) => page.evaluate(() => document.activeElement?.id);
const clicks = (page: Page) =>
  page.evaluate(() => (window as unknown as { clicks: { save: number } }).clicks.save);

for (const [name, template] of Object.entries(TEMPLATES)) {
  test.describe(name, () => {
    test.beforeEach(async ({ page }) => {
      await mount(page, template, { state: { open: true } });
      // Counted here because the harness templates have no handler for it.
      await page.evaluate(() => {
        const counter = { save: 0 };
        Object.assign(window, { clicks: counter });
        document.querySelector('#save')!.addEventListener('click', () => (counter.save += 1));
      });
    });

    test('takes no keys, clicks or focus while it leaves', async ({ page }) => {
      await page.locator('#save').focus();
      const box = (await page.locator('#save').boundingBox())!;
      await set(page, { open: false });
      await expect(page.locator('section')).toHaveAttribute('inert', '');
      // The browser takes the focus away with the next frame.
      await expect.poll(() => focused(page)).not.toBe('save');

      await page.keyboard.press('Enter');
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      expect(await clicks(page)).toBe(0);

      await page.locator('#more').evaluate((el: HTMLElement) => el.focus());
      expect(await focused(page)).not.toBe('more');
    });

    test('screen readers skip it', async ({ page, browserName }) => {
      // Playwright's own ARIA snapshot ignores `inert`, so this asks the browser.
      test.skip(browserName !== 'chromium', 'only Chromium exposes its accessibility tree');
      const session = await page.context().newCDPSession(page);
      const buttons = async () => {
        const { nodes } = await session.send('Accessibility.getFullAXTree');
        return nodes
          .filter((node) => !node.ignored && node.role?.value === 'button')
          .map((node) => node.name?.value)
          .sort();
      };
      expect(await buttons()).toEqual(['Menu', 'More', 'Next', 'Save']);
      await set(page, { open: false });
      await expect.poll(buttons).toEqual(['Menu', 'Next']);
    });

    test('works again when it is shown before it was removed', async ({ page }) => {
      await set(page, { open: false });
      await expect(page.locator('section')).toHaveAttribute('inert', '');
      await set(page, { open: true });
      await expect(page.locator('section')).not.toHaveAttribute('inert');

      await page.locator('#save').focus();
      expect(await focused(page)).toBe('save');
      await page.keyboard.press('Enter');
      expect(await clicks(page)).toBe(1);
    });
  });
}

test('an element the application made inert stays inert when it is shown again', async ({
  page,
}) => {
  await mount(page, `<section *movePresence="s().open" inert ${SLOW}>${BUTTONS}</section>`, {
    state: { open: true },
  });
  await set(page, { open: false });
  await set(page, { open: true });
  await expect.poll(() => page.locator('section').count()).toBe(1);
  await expect(page.locator('section')).toHaveAttribute('inert', '');
});
