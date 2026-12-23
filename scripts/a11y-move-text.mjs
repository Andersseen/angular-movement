#!/usr/bin/env node
/**
 * What the browser accessibility tree exposes for `moveText` hosts (specs 026 and 029), in Chromium,
 * Firefox and WebKit, using the *built* library.
 *
 * The oracle is the browser itself: every host is rendered twice, with and without `moveText`, and
 * both must produce the same tree. That covers names, descriptions, hidden content and duplicated
 * text without this script having an opinion about ARIA. It runs with motion on, with the kill
 * switch, and under reduced motion, before and after the animation is replayed.
 *
 * These are the engines' trees read through Playwright's ARIA snapshot, not a screen-reader test.
 *
 *   node scripts/a11y-move-text.mjs [--dist dist/movement] [--json out.json] [--assert]
 *                                   [--browsers chromium,firefox,webkit]
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('@angular/build'))('esbuild');
const args = process.argv.slice(2);
const option = (name, fallback = null) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const ROOT = resolve(import.meta.dirname, '..');
const BROWSERS = option('--browsers', 'chromium,firefox,webkit').split(',');
const DIST = resolve(ROOT, option('--dist', 'dist/movement'));

/** `@` is where `moveText` goes; it is dropped to render the native twin. */
const HOSTS = {
  heading: '<h2 @>Heading words</h2>',
  paragraph: '<p @>Paragraph words</p>',
  span: '<div><span @>Inline words</span></div>',
  div: '<div @>Generic words</div>',
  words: '<p @ moveTextSplit="words">Split by words</p>',
  button: '<button type="button" @>Save changes</button>',
  link: '<a href="#x" @>Read more</a>',
  listItem: '<ul><li @>List words</li></ul>',
  emoji: '<p @>Family 👨‍👩‍👧 ok</p>',
  multilingual: '<p lang="ja" @>東京 e\u0301t\u00e9 नमस्ते مرحبا</p>',
  spacing: '<p @>  Uneven   spacing  </p>',
  namedParagraph: '<p aria-label="Author name" @>Visible paragraph</p>',
  namedSpan: '<div><span aria-label="Author name" @>Visible span</span></div>',
  namedHeading: '<h2 aria-label="Author name" @>Visible heading</h2>',
  namedButton: '<button type="button" aria-label="Author name" @>Visible button</button>',
  namedLink: '<a href="#x" aria-label="Author name" @>Visible link</a>',
  namedRegion: '<div role="region" aria-label="Author name" @>Visible region</div>',
  region: '<div role="region" @>Region words</div>',
  roleHeading: '<div role="heading" aria-level="3" @>Role heading</div>',
  roleButton: '<div role="button" tabindex="0" @>Role button</div>',
  roleNote: '<p role="note" @>Note words</p>',
  presentation: '<h2 role="presentation" @>Presentational words</h2>',
  labelledBy: '<b id="lb-ID">Outside label</b><p aria-labelledby="lb-ID" @>Labelled words</p>',
  describedBy: '<b id="db-ID">Outside hint</b><h2 aria-describedby="db-ID" @>Described words</h2>',
  hidden: '<p aria-hidden="true" @>Hidden words</p>',
  labelSource:
    '<span id="src-ID" @>Labels a group</span><div role="group" aria-labelledby="src-ID"><i>Body</i></div>',
};
const twin = (html, id, moveText) =>
  html.replaceAll('ID', id).replace('@', moveText ? '[moveText]="preset()"' : '');
const template = Object.entries(HOSTS)
  .map(([key, html]) =>
    [true, false]
      .map(
        (on) =>
          `<section data-k="${key}-${on ? 'motion' : 'native'}">${twin(html, on ? 'm' : 'n', on)}</section>`,
      )
      .join(''),
  )
  .join('')
  // Valid on a native element only as a directive input, so the native twin must not carry it.
  .replace(/(<p)\s+moveTextSplit="words"/g, '$1');

const bundle = await build({
  stdin: {
    resolveDir: ROOT,
    loader: 'js',
    contents: `
      import '@angular/compiler';
      import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
      import { bootstrapApplication } from '@angular/platform-browser';
      import { MoveTextDirective, provideMovement } from ${JSON.stringify(resolve(DIST, 'fesm2022/angular-movement.mjs'))};
      const preset = signal('fade-up');
      const App = Component({
        selector: 'app-root', standalone: true, imports: [MoveTextDirective],
        template: ${JSON.stringify(template)},
      })(class { preset = preset; });
      window.replay = () => preset.update((p) => (p === 'fade-up' ? 'fade-down' : 'fade-up'));
      bootstrapApplication(App, {
        providers: [provideZonelessChangeDetection(), provideMovement({ disabled: !!window.motionOff })],
      }).then(() => setTimeout(() => (window.ready = true), 300));
    `,
  },
  bundle: true,
  format: 'iife',
  write: false,
  logLevel: 'error',
});

const MODES = {
  motion: {},
  disabled: { motionOff: true },
  reduced: { reducedMotion: 'reduce' },
};

const results = {};
const failures = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if (!BROWSERS.includes(name)) continue;
  const browser = await engine.launch();
  results[name] = { version: browser.version(), trees: {}, compared: 0 };
  for (const [mode, { motionOff = false, reducedMotion = 'no-preference' }] of Object.entries(
    MODES,
  )) {
    const page = await browser.newPage({ reducedMotion });
    page.on('pageerror', (error) => failures.push(`${name} ${mode}: ${error.message}`));
    await page.setContent(
      '<!doctype html><html lang="en"><body><app-root></app-root></body></html>',
    );
    await page.evaluate((off) => (window.motionOff = off), motionOff);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForFunction(() => window.ready);
    for (const pass of ['first', 'replayed']) {
      if (pass === 'replayed') {
        await page.evaluate(() => window.replay());
        await page.waitForTimeout(100);
      }
      for (const key of Object.keys(HOSTS)) {
        const tree = (kind) => page.locator(`section[data-k="${key}-${kind}"]`).ariaSnapshot();
        const [actual, native] = [await tree('motion'), await tree('native')];
        results[name].compared += 1;
        if (mode === 'motion' && pass === 'first') results[name].trees[key] = actual;
        if (actual !== native)
          failures.push(
            `${name} ${key} (${mode}, ${pass}): ${JSON.stringify(actual)} instead of ${JSON.stringify(native)}`,
          );
      }
    }
    await page.close();
  }
  await browser.close();
}

const report = { dist: DIST.replace(ROOT + '/', ''), results, failures };
const out = option('--json');
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
for (const [name, { version, compared }] of Object.entries(results))
  console.log(`${name} ${version}: ${compared} host trees compared with their native twin`);
if (failures.length) console.error(`✗ ${failures.length} difference(s)\n${failures.join('\n')}`);
else console.log('✓ every moveText host exposes the same tree as the host without it');
if (args.includes('--assert') && failures.length) process.exit(1);
