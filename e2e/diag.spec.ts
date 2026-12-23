import { test } from '@playwright/test';
import { waitForHydration } from './hydration';
test('press on the rising link', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  await page.evaluate(() => {
    (window as any).ev = [];
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
      addEventListener(t, (e) => {
        const a = [...document.querySelectorAll('app-paths a')].at(-1)!.getBoundingClientRect();
        (window as any).ev.push([t, (e.target as Element).tagName, (e.target as Element).className.toString().slice(0, 20), (e as MouseEvent).clientY, a.top, a.bottom, performance.now(), e.defaultPrevented]);
      }, true);
  });
  await page.getByRole('link', { name: 'Open the API reference' }).click();
  await page.waitForTimeout(1500);
  const ok = page.url().endsWith('/docs/reference');
  console.log('PRESS', ok, JSON.stringify(await page.evaluate(() => (window as any).ev)));
});
test('hide panel detaches', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  const s = page.locator('app-explore');
  await s.locator('[data-step="interaction"]').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const L: any[] = ((window as any).log = []);
    const snap = (t: string) => L.push([t, Math.round(performance.now()), Math.round(scrollY), document.querySelector('app-explore [role=tab][aria-selected=true]')?.textContent?.trim()]);
    addEventListener('scroll', () => snap('scroll'), { passive: true });
    new MutationObserver(() => snap('tab')).observe(document.querySelector('app-explore [role=tablist]')!, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
  });
  await s.getByRole('tab', { name: 'Presence' }).click();
  const t = await page.evaluate(() => performance.now());
  const ok = await s.getByRole('button', { name: 'Hide panel' }).click({ timeout: 4000 }).then(() => true, () => false);
  const log = (await page.evaluate(() => (window as any).log)) as any[];
  console.log('HIDE', ok, Math.round(t), JSON.stringify(log.filter((e, i) => e[0] === 'tab' || i < 3 || i % 6 === 0 || e[2] !== log[i - 1]?.[2] + 0 && Math.abs(e[2] - log[i - 1]?.[2]) > 80)));
});
