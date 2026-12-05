#!/usr/bin/env node
/**
 * Motion scope measurements (spec 025): narrow-import bundle cost and runtime resource use, taken
 * from the *built* library in headless Chromium. Run `ng build movement` first.
 *
 *   node scripts/bench-motion-scope.mjs [--baseline <other dist/movement>] [--json out.json]
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

// esbuild is the one @angular/build ships with, so no new dependency.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('@angular/build'))('esbuild');

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const ROOT = resolve(import.meta.dirname, '..');
const fesm = (dist) => resolve(dist, 'fesm2022/angular-movement.mjs');
const current = fesm(resolve(ROOT, 'dist/movement'));
const baseline = option('--baseline') ? fesm(option('--baseline')) : null;

async function size(entry, name) {
  const result = await build({
    stdin: {
      contents: `export { ${name} } from ${JSON.stringify(entry)};`,
      resolveDir: ROOT,
    },
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    external: ['@angular/*', 'rxjs', 'rxjs/*', 'tslib'],
    define: { ngDevMode: 'false', ngJitMode: 'false' },
  });
  const code = result.outputFiles[0].contents;
  return { bytes: code.length, gzip: gzipSync(code).length };
}

const bundle = {};
for (const name of ['MoveAnimator', 'MoveEnterDirective', 'injectMotionScope']) {
  bundle[name] = {
    before: baseline && name !== 'injectMotionScope' ? await size(baseline, name) : null,
    after: await size(current, name),
  };
}

const harness = await build({
  stdin: {
    resolveDir: ROOT,
    contents: `
      import '@angular/compiler';
      import { createEnvironmentInjector, runInInjectionContext, EnvironmentInjector } from '@angular/core';
      import { createApplication } from '@angular/platform-browser';
      import { injectMotionScope, MoveAnimator } from ${JSON.stringify(current)};

      createApplication().then((app) => {
        const root = app.injector.get(EnvironmentInjector);
        const animator = app.injector.get(MoveAnimator);
        const owner = () => {
          const injector = createEnvironmentInjector([], root);
          return { injector, scope: runInInjectionContext(injector, injectMotionScope) };
        };
        window.bench = { owner, animator };
      });
    `,
  },
  bundle: true,
  format: 'iife',
  write: false,
});

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<div id="host"></div>');
await page.addScriptTag({ content: harness.outputFiles[0].text });
await page.waitForFunction(() => window.bench);
const cdp = await page.context().newCDPSession(page);
const heap = async () => {
  await cdp.send('HeapProfiler.collectGarbage');
  return (await cdp.send('Runtime.getHeapUsage')).usedSize;
};

await page.evaluate(() => {
  window.calls = { timeout: 0, raf: 0 };
  const timeout = window.setTimeout.bind(window);
  const raf = window.requestAnimationFrame.bind(window);
  window.setTimeout = (...a) => ((window.calls.timeout += 1), timeout(...a));
  window.requestAnimationFrame = (cb) => ((window.calls.raf += 1), raf(cb));
  window.rawTimeout = timeout;
  window.elements = (n) => {
    const host = document.getElementById('host');
    host.replaceChildren(...Array.from({ length: n }, () => document.createElement('div')));
    return [...host.children];
  };
  window.median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
});

const scopeCreation = await page.evaluate(() => {
  const owners = Array.from({ length: 1000 }, () => window.bench.owner().injector);
  owners.forEach((o) => o.destroy());
  const samples = [];
  for (let r = 0; r < 15; r += 1) {
    const injectors = [];
    const t = performance.now();
    for (let i = 0; i < 1000; i += 1) injectors.push(window.bench.owner().injector);
    samples.push(performance.now() - t);
    injectors.forEach((o) => o.destroy());
  }
  return { msPer1000IncludingInjector: window.median(samples) };
});

const concurrency = [];
for (const n of [1, 10, 50, 100]) {
  concurrency.push(
    await page.evaluate(async (n) => {
      const frames = { opacity: [0, 1], y: [10, 0] };
      const setup = { manual: [], scope: [], cancel: [] };
      const { scope, injector } = window.bench.owner();
      for (let r = 0; r < 21; r += 1) {
        let els = window.elements(n);
        let t = performance.now();
        const handles = els.map((el) =>
          window.bench.animator.animate(el, frames, { duration: 1000 }),
        );
        setup.manual.push(performance.now() - t);
        handles.forEach((h) => h.cancel());

        els = window.elements(n);
        window.calls = { timeout: 0, raf: 0 };
        t = performance.now();
        const run = scope.run((m) => m.stagger(els, frames, { each: 5, duration: 1000 }));
        setup.scope.push(performance.now() - t);
        var animations = document.getAnimations().length;
        t = performance.now();
        scope.cancel();
        setup.cancel.push(performance.now() - t);
        await run;
      }
      const result = {
        elements: n,
        manualSetupMs: window.median(setup.manual),
        scopeSetupMs: window.median(setup.scope),
        cancelMs: window.median(setup.cancel),
        animationsWhileRunning: animations,
        animationsAfterCancel: document.getAnimations().length,
        timersAndRafScheduled: window.calls,
      };
      injector.destroy();
      return result;
    }, n),
  );
}

const frames = await page.evaluate(async () => {
  const els = window.elements(100);
  const { scope, injector } = window.bench.owner();
  const deltas = [];
  let last = performance.now();
  let running = true;
  const raf = (cb) => requestAnimationFrame(cb);
  const tick = (now) => {
    deltas.push(now - last);
    last = now;
    if (running) raf(tick);
  };
  raf(tick);
  await scope.run((m) => m.stagger(els, { y: [10, 0] }, { each: 5, duration: 400 }));
  running = false;
  injector.destroy();
  deltas.sort((a, b) => a - b);
  return {
    samples: deltas.length,
    p50Ms: deltas[Math.floor(deltas.length * 0.5)],
    p95Ms: deltas[Math.floor(deltas.length * 0.95)],
  };
});

const idle = await page.evaluate(async () => {
  const owners = Array.from({ length: 100 }, () => window.bench.owner());
  window.calls = { timeout: 0, raf: 0 };
  await new Promise((r) => window.rawTimeout(r, 1000));
  const result = { ...window.calls, scopes: owners.length };
  owners.forEach((o) => o.injector.destroy());
  return result;
});

const cycle = (count) =>
  page.evaluate(async (count) => {
    for (let i = 0; i < count; i += 1) {
      const els = window.elements(20);
      const { scope, injector } = window.bench.owner();
      const run = scope.run(async (m) => {
        await Promise.all([
          m.stagger(els, { opacity: [0, 1] }, { each: 10 }),
          (async () => {
            await m.delay(5000);
          })(),
        ]);
      });
      injector.destroy();
      await run;
    }
    document.getElementById('host').replaceChildren();
    return document.getAnimations().length;
  }, count);
await cycle(100);
const before = await heap();
const left = await cycle(500);
const retained = {
  mountDestroyCycles: 500,
  animationsLeft: left,
  heapGrowthBytes: (await heap()) - before,
};

const report = {
  date: new Date().toISOString(),
  chromium: browser.version(),
  platform: `${process.platform} ${process.arch}, node ${process.version}, headless`,
  bundleMinified: bundle,
  scopeCreation,
  concurrency,
  frameIntervals100Elements: frames,
  idleOneSecond: idle,
  retained,
};
await browser.close();
console.log(JSON.stringify(report, null, 2));
if (option('--json')) writeFileSync(option('--json'), `${JSON.stringify(report, null, 2)}\n`);
