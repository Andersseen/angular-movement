import { expect, test } from '@playwright/test';

/** The landing template is server-rendered: its first screen is painted before Angular starts. */
test('the title of the template never disappears once it has been seen', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: number[] = [];
    Object.assign(window, { titleOpacity: seen });
    const sample = () => {
      const title = document.querySelector('app-template-hero h1');
      if (title) {
        let opacity = 1;
        for (let node: Element | null = title; node; node = node.parentElement)
          opacity *= Number(getComputedStyle(node).opacity);
        seen.push(opacity);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/templates');
  await page.waitForSelector('app-root[data-hydrated="true"]');
  // Longer than the slowest entrance of the first screen, so a replay cannot go unnoticed.
  await page.waitForTimeout(2000);

  const opacity = await page.evaluate(
    () => (window as unknown as { titleOpacity: number[] }).titleOpacity,
  );
  expect(opacity.length).toBeGreaterThan(20);
  expect(opacity[0]).toBe(1);
  expect(Math.min(...opacity)).toBe(1);
});

test('the actions of the template are links, not buttons that navigate', async ({ page }) => {
  await page.goto('/templates');
  const hero = page.locator('app-template-hero');
  await expect(hero.getByRole('link', { name: 'Start from docs' })).toHaveAttribute(
    'href',
    '/docs/get-started',
  );
  await expect(hero.getByRole('link', { name: 'Browse demos' })).toHaveAttribute(
    'href',
    /^\/demos/,
  );
  await expect(
    page.locator('app-template-cta').getByRole('link', { name: 'Open implementation notes' }),
  ).toHaveAttribute('href', '/docs/get-started');
  await expect(page.locator('app-template-hero button, app-template-cta button')).toHaveCount(0);
});

test('the setup shows every file a new application needs', async ({ page }) => {
  await page.goto('/templates');
  const setup = page.locator('#setup');
  await expect(setup).toContainText('tailwindcss @tailwindcss/postcss postcss');
  await setup.getByRole('heading', { name: '2. Copy the setup files' }).scrollIntoViewIfNeeded();
  for (const [file, content] of [
    ['src/styles.css', "@import '@voltui/components/themes.css'"],
    ['.postcssrc.json', '@tailwindcss/postcss'],
    ['src/app/app.config.ts', 'provideVoltTheme('],
    ['src/app/app.routes.ts', 'landing'],
    ['src/app/landing/landing.ts', "from './hero'"],
  ]) {
    await setup.getByRole('button', { name: file, exact: true }).click();
    const code = setup.getByRole('region', { name: `${file} source code` });
    await expect(code).toContainText(content);
    await expect(code).not.toContainText("from 'movement'");
  }
  await expect(setup.getByTestId('copy-code').first()).toBeVisible();

  // A long file scrolls inside its box instead of covering the next step.
  await setup.getByRole('button', { name: 'src/styles.css', exact: true }).click();
  const files = await setup.locator('app-template-setup-files').boundingBox();
  const code = await setup
    .getByRole('region', { name: 'src/styles.css source code' })
    .boundingBox();
  expect(code!.y + code!.height).toBeLessThanOrEqual(files!.y + files!.height + 1);
});
