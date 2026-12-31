import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { waitForHydration } from './hydration';
import { atRest } from './at-rest';

const libraryVersion = JSON.parse(readFileSync('projects/movement/package.json', 'utf8'))
  .version as string;

test('the home page presents the product: one h1, CTAs, install command and real version', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('Motion for Angular');
  await expect(page.locator('main')).toHaveCount(1);

  const hero = page.locator('app-hero');
  await expect(hero.getByText(`v${libraryVersion}`)).toBeVisible();
  await expect(hero.getByText('npm install angular-movement').first()).toBeVisible();
  await expect(hero.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/Andersseen/angular-movement',
  );

  // The showcase below the hero keeps its source behind a Volt accordion, opened on demand.
  await waitForHydration(page);
  const demo = page.locator('app-state-demo');
  await demo.getByRole('button', { name: 'Show the code' }).click();
  await expect(demo.locator('app-code-block')).toBeVisible();
});

test('the navbar lists the sections and marks the current one; the home introduces the templates', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const [name, href] of [
    ['Docs', '/docs'],
    ['API', '/docs/reference'],
    ['Demos', '/demos'],
    ['Templates', '/templates'],
  ]) {
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
  }

  // Exactly one link reads as current, even where the API section nests inside the docs.
  for (const [path, current] of [
    ['/docs/get-started', 'Docs'],
    ['/docs/reference', 'API'],
    ['/demos/hover', 'Demos'],
    ['/templates', 'Templates'],
  ]) {
    await page.goto(path);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(current);
  }
  await page.goto('/');
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);

  const templates = page.locator('app-home-templates');
  await expect(templates.getByRole('heading', { name: 'Start from a template' })).toBeVisible();
  await waitForHydration(page);
  // The card rises as it enters the screen: let it arrive before pressing.
  const preview = templates.getByRole('link', { name: 'Preview template' });
  await preview.scrollIntoViewIfNeeded();
  await atRest(preview);
  await preview.click();
  await expect(page).toHaveURL(/\/templates$/);
});

test('the call-to-action links go where they say', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Get started' }).first().click();
  await expect(page).toHaveURL(/\/docs\/get-started$/);

  await page.goto('/');
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Explore demos' }).first().click();
  await expect(page).toHaveURL(/\/demos$/);

  // The closing card rises as it enters the screen: a press that starts on the link and ends beside it
  // is not a click, so let it arrive first, as a visitor would.
  await page.goto('/');
  await waitForHydration(page);
  const guide = page.locator('app-install').getByRole('link', { name: 'Read the guide' });
  await guide.scrollIntoViewIfNeeded();
  await atRest(guide);
  await guide.click();
  await expect(page).toHaveURL(/\/docs\/get-started$/);

  // The three ways in are all one press away from the end of the page.
  await page.goto('/');
  for (const href of ['/docs', '/docs/reference', '/demos'])
    await expect(page.locator(`footer a[href="${href}"]`)).toBeVisible();
});

test('code-to-result: the controls drive the real directive and the code beside it', async ({
  page,
}) => {
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-explore');
  await expect(async () => {
    await section.getByRole('tab', { name: 'Enter', exact: true }).click();
    await expect(section.getByTestId('enter-target')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await atRest(section.locator('[data-step="enter"]'));
  const panel = section.getByRole('tabpanel', { name: 'Enter' });

  // Hydration publishes `ng` slightly before every listener is attached: retry the interaction.
  await expect(async () => {
    await section.getByLabel('Preset').selectOption('zoom-in');
    await expect(panel.locator('app-code-block')).toContainText('moveEnter="zoom-in"', {
      timeout: 1000,
    });
  }).toPass({ timeout: 10_000 });
  await expect(section.getByTestId('enter-target')).toContainText('zoom-in');

  await section.getByLabel('Easing').selectOption('linear');
  await expect(panel.locator('app-code-block')).toContainText('moveEasing="linear"');

  // The Volt slider is keyboard-operable: End jumps to the maximum.
  await section.getByRole('slider', { name: 'Duration' }).press('End');
  await expect(panel.locator('app-code-block')).toContainText('moveDuration="1500ms"');

  await section.getByRole('button', { name: 'Replay' }).click();
  await expect(section.getByTestId('enter-target')).toContainText('entered');
});

test('the honest-positioning section is present and links the decision guide', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Use the simplest tool that works' }),
  ).toBeVisible();
  await expect(page.locator('a[href="/docs/choose-a-tool"]').first()).toBeVisible();
});

test('Templates page renders the landing example', async ({ page }) => {
  await page.goto('/templates');

  await expect(
    page.getByRole('heading', { name: 'Launch polished Angular pages with motion built in.' }),
  ).toBeVisible();
  await expect(page.getByText('Standard landing blocks, Angular-native motion.')).toBeVisible();
  await expect(page.getByText('Get the starter')).toBeVisible();
  await expect(page.locator('main')).toHaveCount(1);
});

test('the explore tabs run real directives and switch with the keyboard', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-explore');
  // The middle of the screen decides the step, so go to the first one and not to "the section".
  await section
    .locator('[data-step="interaction"]')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(section.getByTestId('interaction-target')).toBeVisible();

  await expect(async () => {
    await section.getByRole('tab', { name: 'Presence' }).click();
    await expect(section.getByTestId('presence-target')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  // The tab scrolls the story to its step. Clicking sooner makes Playwright scroll too, which moves
  // the story to another step and takes the button away.
  const hide = section.getByRole('button', { name: 'Hide panel' });
  await atRest(section.locator('[data-step="presence"]'));
  await hide.click();
  await expect(section.getByTestId('presence-target')).toBeHidden();

  await section.getByRole('tab', { name: 'Stagger' }).click();
  await expect(section.getByTestId('stagger-list').locator('li')).toHaveCount(6);
  await expect(
    section.locator('[data-step="stagger"]').getByRole('link', { name: 'Read the guide' }),
  ).toHaveAttribute('href', '/docs/guides/stagger-and-scroll');
});

test('scrolling the story swaps the sticky window to the matching example', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-explore');
  for (const [step, tab] of [
    ['variants', 'State'],
    ['presence', 'Presence'],
  ]) {
    await section
      .locator(`[data-step="${step}"]`)
      .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(section.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
  }
  await expect(section.getByTestId('presence-target')).toBeVisible();
});

test('a tab stays selected however long its scroll takes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-explore');
  await section
    .locator('[data-step="interaction"]')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(section.getByRole('tab', { name: 'Hover & press' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // A browser that needs three seconds for the smooth scroll, crossing every step on the way.
  await page.evaluate(() => {
    Element.prototype.scrollIntoView = function () {
      const { top, height } = this.getBoundingClientRect();
      const from = scrollY;
      const distance = top + height / 2 - innerHeight / 2;
      const start = performance.now();
      const step = () => {
        const progress = Math.min(1, (performance.now() - start) / 3000);
        scrollTo({ top: from + distance * progress, behavior: 'instant' });
        if (progress < 1) requestAnimationFrame(step);
      };
      step();
    };
    const seen: string[] = [];
    Object.assign(window, { seen });
    const tabs = document.querySelector('app-explore [role="tablist"]')!;
    new MutationObserver(() => {
      const name = tabs.querySelector('[aria-selected="true"]')?.textContent?.trim();
      if (name && seen.at(-1) !== name) seen.push(name);
    }).observe(tabs, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
  });
  await section.getByRole('tab', { name: 'Stagger' }).click();
  await expect
    .poll(() =>
      section.locator('[data-step="stagger"]').evaluate((el) => {
        const { top, height } = el.getBoundingClientRect();
        return Math.abs(top + height / 2 - innerHeight / 2);
      }),
    )
    .toBeLessThan(5);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
    'Stagger',
  ]);
});

test('the "why" carousel moves between reasons with Volt buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-features');
  const previous = section.getByRole('button', { name: 'Previous reason' });
  const next = section.getByRole('button', { name: 'Next reason' });
  await next.scrollIntoViewIfNeeded();
  await expect(previous).toBeDisabled();
  await expect(section.locator('.feature-card.is-active h3')).toHaveText('Signals in, motion out');
  await next.click();
  await expect(section.locator('.feature-card.is-active h3')).toHaveText(
    'Native browser animation',
  );
  await expect(previous).toBeEnabled();
});

test('the FAQ is a Volt accordion with answers that link to the docs', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  await page.waitForLoadState('networkidle');
  const trigger = page.getByRole('button', { name: 'Does it work with SSR and zoneless apps?' });
  await trigger.scrollIntoViewIfNeeded();
  await expect(async () => {
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(
    page
      .locator('volt-accordion-item', { hasText: 'SSR and zoneless' })
      .locator('a[href="/docs/accessibility"]'),
  ).toBeVisible();
});

test('every landing control is a Volt UI atom (no hand-rolled buttons)', async ({ page }) => {
  await page.goto('/');
  await waitForHydration(page);
  await page.waitForLoadState('networkidle');
  // Every button is either Volt's own element (voltButton) or lives inside a Volt component.
  const rogue = await page.evaluate(() =>
    [...document.querySelectorAll('main button, nav button, footer button')]
      .filter((el) => !el.hasAttribute('voltbutton'))
      .filter(
        (el) =>
          !el.closest(
            'volt-button, volt-tabs, volt-accordion, volt-toggle-group, volt-checkbox, volt-slider, app-code-block',
          ),
      )
      .map((el) => el.outerHTML.slice(0, 120)),
  );
  expect(rogue).toEqual([]);
});

test('every template section shows its own code, ready to paste into another project', async ({
  page,
}) => {
  await page.goto('/templates');
  await waitForHydration(page);
  for (const [name, file, selector] of [
    ['hero', 'hero.ts', 'app-template-hero'],
    ['feature grid', 'feature-grid.ts', 'app-template-feature-grid'],
    ['steps', 'steps.ts', 'app-template-steps'],
    ['call to action', 'cta.ts', 'app-template-cta'],
  ]) {
    const toggle = page.getByRole('button', { name: `Show the ${name} code` });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    const code = page.getByRole('region', { name: `${file} source code` });
    await expect(code).toContainText(`selector: '${selector}'`);
    await expect(code).toContainText("from 'angular-movement'");
    await page.getByRole('button', { name: `Hide the ${name} code` }).click();
    await expect(code).toHaveCount(0);
  }
});

test('the template does not collect an address nobody reads', async ({ page }) => {
  await page.goto('/templates');
  await expect(page.getByRole('main').locator('input')).toHaveCount(0);
});

test('the navbar and the hero name the version, nothing else', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.hero-pill')).toHaveText(/^\s*v\d+\.\d+\.\d+ · Angular 21 and 22\s*$/);
  await expect(page.locator('app-navbar volt-badge').first()).toHaveText(/^\s*v\d+\.\d+\.\d+\s*$/);
});

test('the first screen shows an interface the library animates, and it can be replayed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  const demo = page.getByTestId('hero-demo');
  await expect(demo).toBeInViewport({ ratio: 1 });

  // It runs once on its own, then waits.
  await expect(demo).toHaveAttribute('data-completed', '3');
  await expect(demo.getByText('Live', { exact: true })).toBeVisible();

  await demo.getByRole('button', { name: 'Publish again' }).click();
  await expect(demo).toHaveAttribute('data-completed', '0');
  await expect(demo.getByText('Live', { exact: true })).toBeHidden();
  await expect(demo).toHaveAttribute('data-completed', '3');
});

test('the first screen waits to be asked under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await waitForHydration(page);
  const demo = page.getByTestId('hero-demo');
  await expect(demo).toHaveAttribute('data-completed', '0');
  await demo.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(demo).toHaveAttribute('data-completed', '3');
});

test('the home page has eight sections, each with its own heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('app-home section')).toHaveCount(8);
});

test('a visitor can turn the animation back halfway and it never jumps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  const section = page.locator('app-explore');
  await expect(async () => {
    await section.getByRole('tab', { name: 'State' }).click();
    await expect(section.getByTestId('turn-back-target')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await atRest(section.locator('[data-step="variants"]'));

  await section.getByRole('button', { name: 'Send it over' }).click();
  // Where it is in every frame, from before the visitor changes their mind until it is back.
  const path = await section.evaluate(async (root) => {
    const target = root.querySelector('[data-testid="turn-back-target"]')!;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const left = () => target.getBoundingClientRect().left;
    const start = left();
    const width = target.getBoundingClientRect().width;
    while (left() - start < width * 0.4) await frame();
    const seen = [left()];
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Send it back')!
      .click();
    do {
      await frame();
      seen.push(left());
    } while (target.getAnimations().length > 0);
    return seen.map((at) => (at - start) / width);
  });
  // The biggest step between two frames; the old jump went to the far end, 60 % away.
  const steps = path.slice(1).map((at, i) => Math.abs(at - path[i]));
  expect(Math.max(...path)).toBeLessThan(0.8);
  expect(Math.max(...steps)).toBeLessThan(0.3);
});

test('the live examples take at most half of the 2,900 px it used to', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await waitForHydration(page);
  const box = await page.locator('app-explore section').boundingBox();
  expect(box?.height).toBeLessThanOrEqual(1450);
});
