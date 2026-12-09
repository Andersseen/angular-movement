#!/usr/bin/env node
/**
 * What the browser accessibility tree exposes for `moveText` hosts (spec 026), in Chromium,
 * Firefox and WebKit, using the *built* library. This inspects the engines' accessibility trees via
 * Playwright's ARIA snapshot; it is not a screen-reader test.
 *
 *   node scripts/a11y-move-text.mjs [--dist dist/movement] [--json out.json] [--assert]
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
const DIST = resolve(ROOT, option('--dist', 'dist/movement'));

const HOSTS = {
  heading: '<h2 moveText="fade-up">Heading words</h2>',
  paragraph: '<p moveText="fade-up">Paragraph words</p>',
  span: '<div><span moveText="fade-up">Inline words</span></div>',
  words: '<p moveText="fade-up" moveTextSplit="words">Split by words</p>',
  emoji: '<p moveText="fade-up">Family 👨‍👩‍👧 ok</p>',
};

const bundle = await build({
  stdin: {
    resolveDir: ROOT,
    loader: 'js',
    contents: `
      import '@angular/compiler';
      import { Component, provideZonelessChangeDetection } from '@angular/core';
      import { bootstrapApplication } from '@angular/platform-browser';
      import { MoveTextDirective } from ${JSON.stringify(resolve(DIST, 'fesm2022/angular-movement.mjs'))};
      const hosts = ${JSON.stringify(HOSTS)};
      const App = Component({
        selector: 'app-root', standalone: true, imports: [MoveTextDirective],
        template: Object.entries(hosts).map(([k, h]) => '<section data-k="' + k + '">' + h + '</section>').join(''),
      })(class {});
      bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] })
        .then(() => setTimeout(() => (window.ready = true), 300));
    `,
  },
  bundle: true,
  format: 'iife',
  write: false,
  logLevel: 'error',
});

const results = {};
const failures = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html lang="en"><body><app-root></app-root></body></html>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.waitForFunction(() => window.ready);
  results[name] = { version: browser.version() };
  for (const key of Object.keys(HOSTS)) {
    const snapshot = await page.locator(`section[data-k="${key}"]`).ariaSnapshot();
    const text = HOSTS[key].replace(/<[^>]+>/g, '');
    results[name][key] = snapshot;
    // The full text must be exposed exactly once (as a name or as text), never zero times or twice.
    const occurrences = snapshot.split(text).length - 1;
    if (occurrences !== 1)
      failures.push(`${name} ${key}: text exposed ${occurrences}× — ${JSON.stringify(snapshot)}`);
  }
  await browser.close();
}

const report = { dist: DIST.replace(ROOT + '/', ''), results, failures };
const out = option('--json');
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (args.includes('--assert') && failures.length) process.exit(1);
