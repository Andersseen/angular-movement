import { test } from '@playwright/test';
import { waitForHydration } from './hydration';
test('probe a render mid-way', async ({ page }) => {
  await page.goto('/demos/layout');
  await waitForHydration(page);
  const press = (id: string) => page.getByTestId(id).evaluate((el) => (el as HTMLElement).click());
  await press('layout-nest-button');
  await page.waitForTimeout(700);
  const out = await page.evaluate(async () => {
    const parent = document.querySelector('[data-testid=layout-demo-items]') as HTMLElement;
    const item = document.querySelectorAll('[data-testid=layout-demo-item]')[3] as HTMLElement;
    (document.querySelector('[data-testid=layout-resize-button]') as HTMLElement).click();
    const rows: unknown[] = [];
    const read = (tag: string) => {
      const row: unknown[] = [tag];
      for (const el of [parent, item]) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const sx = parseFloat(cs.scale) || 1;
        const r2 = el.getBoundingClientRect();
        const a = el.getAnimations()[0];
        row.push([+(r.width - sx * el.offsetWidth * (el === item ? parent.getBoundingClientRect().width / parent.offsetWidth : 1)).toFixed(3), +(r2.left - r.left).toFixed(3), cs.translate, +(a?.currentTime as number)]);
      }
      rows.push(row);
    };
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      read('raf');
      const t = performance.now();
      while (performance.now() - t < 8);
      read('spin8');
      await new Promise((r) => setTimeout(r, 3));
      read('task');
    }
    return rows;
  });
  console.log('PROBE', JSON.stringify(out));
});
