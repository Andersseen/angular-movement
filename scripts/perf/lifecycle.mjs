#!/usr/bin/env node
/**
 * Lifecycle, resource and frame-time harness (spec 026). Runs the *built* library (`dist/movement`
 * by default, or `--dist <dir>` for a baseline build) in a real browser, with Angular components
 * compiled JIT, and records machine-readable measurements. Nothing here uses fake timers.
 *
 *   node scripts/perf/lifecycle.mjs [--dist dist/movement] [--browser chromium|firefox|webkit]
 *     [--scenarios dashboard,springs,mount,hidden,scroll,session] [--cycles 1000] [--minutes 0]
 *     [--sample-seconds 30] [--json out.json] [--assert]
 *
 * `--assert` turns the bounded invariants (idle frames, pending resources after teardown, finite
 * springs) into a non-zero exit, for the required CI subset. Heap and timing numbers are recorded,
 * never asserted: there is no reference hardware to hold them against.
 *
 * Heap and DOM-node metrics need CDP and are only collected in Chromium.
 */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('@angular/build'))('esbuild');

const args = process.argv.slice(2);
const option = (name, fallback = null) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const ROOT = resolve(import.meta.dirname, '../..');
const DIST = resolve(ROOT, option('--dist', 'dist/movement'));
const BROWSER = option('--browser', 'chromium');
const SCENARIOS = option('--scenarios', 'dashboard,springs,mount,hidden,scroll').split(',');
const CYCLES = Number(option('--cycles', '1000'));
const MINUTES = Number(option('--minutes', '0'));
const SAMPLE_SECONDS = Number(option('--sample-seconds', '30'));
const ASSERT = args.includes('--assert');
const angularVersion = require('@angular/core/package.json').version;
const libraryVersion = require(resolve(DIST, 'package.json')).version;

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

// ── Page bundle: the library from DIST plus JIT workload components ───────────────────────────────
const bundle = await build({
  stdin: {
    resolveDir: ROOT,
    loader: 'js',
    contents: /* js */ `
      import '@angular/compiler';
      import {
        ApplicationRef, ChangeDetectionStrategy, Component, EnvironmentInjector, Injector,
        computed, createComponent, inject, provideZonelessChangeDetection, signal,
      } from '@angular/core';
      import { createApplication } from '@angular/platform-browser';
      import * as M from ${JSON.stringify(resolve(DIST, 'fesm2022/angular-movement.mjs'))};

      const ALL = M.MOVEMENT_DIRECTIVES;

      // A: one dashboard tile — source signal → spring → derived values bound to style.
      const Tile = Component({
        selector: 'perf-tile', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
        template: '<div class="bar" [style.width.%]="spring()" [style.opacity]="alpha()"></div>',
      })(class Tile {
        source = signal(0);
        spring = M.moveSpringValue(this.source, { stiffness: 210, damping: 24 });
        alpha = M.moveTransform(this.spring, [0, 100], [0.3, 1]);
        constructor() { window.__tiles.push(this); }
      });

      const Dashboard = Component({
        selector: 'perf-dashboard', standalone: true, imports: [Tile],
        template: '@for (i of tiles; track i) { <perf-tile /> }',
      })(class Dashboard { tiles = Array.from({ length: window.__tileCount }, (_, i) => i); });

      // B/E/G: a representative feature view — every directive family plus a motion scope run.
      const Feature = Component({
        selector: 'perf-feature', standalone: true, imports: [...ALL],
        template: \`
          <section>
            <h2 moveText="fade-up">Quarterly motion report</h2>
            <div moveEnter="fade-up">enter</div>
            <button type="button" moveWhileHover moveWhileTap moveWhileFocus="lift">action</button>
            <div moveInView="fade-up">in view</div>
            <ul moveStagger [moveStaggerStep]="20">
              @for (i of items; track i) { <li moveEnter="fade-in">row {{ i }}</li> }
            </ul>
            <div moveLayout [style.height.px]="tall() ? 80 : 40">layout</div>
            <div moveDrag style="width:40px;height:40px">drag</div>
            <div moveLoop="pulse" >loop</div>
            <div [moveScroll]="{ opacity: [0, 1] }">scroll</div>
            <div moveParallax="0.2">parallax</div>
            <div *movePresence="show()" move="fade-in">presence</div>
            <span class="scope">{{ spring() }}</span>
            <div class="scoped" style="display:flex">
              @for (i of items; track i) { <i class="dot">.</i> }
            </div>
          </section>\`,
      })(class Feature {
        items = Array.from({ length: 12 }, (_, i) => i);
        tall = signal(false);
        show = signal(true);
        source = signal(0);
        spring = M.moveSpringValue(this.source);
        scope = M.injectMotionScope();
        host = inject(Injector);
        start(el) {
          this.source.set(100);
          this.tall.set(true);
          this.show.set(false);
          const dots = [...el.querySelectorAll('.dot')];
          return this.scope.run(async (m) => {
            await m.stagger(dots, { opacity: [0, 1], y: [8, 0] }, { each: 15, duration: 200 });
            await m.delay(50);
          });
        }
      });

      // F (navigation): alternate between three distinct views like route changes.
      const ViewA = Component({ selector: 'perf-a', standalone: true, imports: [...ALL],
        template: '<div moveEnter="slide-up">A</div><h3 moveText="blur-in">Alpha view</h3>' })(class {});
      const ViewB = Component({ selector: 'perf-b', standalone: true, imports: [...ALL],
        template: '<ul moveStagger>@for (i of [1,2,3,4,5,6]; track i) { <li moveEnter="fade-left">{{ i }}</li> }</ul>' })(class {});

      window.__tiles = [];
      window.__tileCount = 0;
      createApplication({ providers: [provideZonelessChangeDetection()] }).then((app) => {
        const appRef = app.injector.get(ApplicationRef);
        const env = app.injector.get(EnvironmentInjector);
        const mount = (type, container) => {
          const host = document.createElement('div');
          container.appendChild(host);
          const ref = createComponent(type, { environmentInjector: env, hostElement: host });
          appRef.attachView(ref.hostView);
          ref.changeDetectorRef.detectChanges();
          return {
            ref,
            destroy() { appRef.detachView(ref.hostView); ref.destroy(); host.remove(); },
          };
        };
        window.perf = {
          M, appRef, env, mount, Dashboard, Feature, ViewA, ViewB,
          smooth: () => app.injector.get(M.SmoothScrollService),
          tick: () => appRef.tick(),
        };
      });
    `,
  },
  bundle: true,
  format: 'iife',
  write: false,
  define: { ngDevMode: 'false' },
  logLevel: 'error',
});

// ── Instrumentation installed before any page script ─────────────────────────────────────────────
const instrument = () => {
  const r = (window.__res = {
    rafPending: new Set(),
    rafRuns: 0,
    timeouts: new Set(),
    intervals: new Set(),
    observed: new Map(),
    longTasks: 0,
  });
  const raf = window.requestAnimationFrame.bind(window);
  const caf = window.cancelAnimationFrame.bind(window);
  window.__rawRaf = raf;
  // While suspended, frames are held (as a hidden tab does) and delivered on resume with the
  // real timestamp of the first frame after it.
  r.suspended = false;
  r.held = [];
  window.requestAnimationFrame = (cb) => {
    const id = raf(function deliver(t) {
      if (r.suspended) {
        r.held.push([id, cb]);
        return;
      }
      r.rafPending.delete(id);
      r.rafRuns += 1;
      cb(t);
    });
    r.rafPending.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    r.rafPending.delete(id);
    r.held = r.held.filter(([heldId]) => heldId !== id);
    caf(id);
  };
  window.__suspend = () => (r.suspended = true);
  window.__resume = () => {
    r.suspended = false;
    const held = r.held;
    r.held = [];
    raf((t) => {
      for (const [id, cb] of held) {
        if (!r.rafPending.has(id)) continue;
        r.rafPending.delete(id);
        r.rafRuns += 1;
        cb(t);
      }
    });
  };
  const st = window.setTimeout.bind(window);
  const ct = window.clearTimeout.bind(window);
  window.__rawTimeout = st;
  window.setTimeout = (cb, ms, ...rest) => {
    const id = st(
      (...a) => {
        r.timeouts.delete(id);
        if (typeof cb === 'function') cb(...a);
      },
      ms,
      ...rest,
    );
    r.timeouts.add(id);
    return id;
  };
  window.clearTimeout = (id) => {
    r.timeouts.delete(id);
    ct(id);
  };
  const si = window.setInterval.bind(window);
  const ci = window.clearInterval.bind(window);
  window.setInterval = (...a) => {
    const id = si(...a);
    r.intervals.add(id);
    return id;
  };
  window.clearInterval = (id) => {
    r.intervals.delete(id);
    ci(id);
  };
  for (const name of ['IntersectionObserver', 'ResizeObserver', 'MutationObserver']) {
    const Native = window[name];
    if (!Native) continue;
    window[name] = class extends Native {
      static get name() {
        return name;
      }
      observe(target, ...rest) {
        const set = r.observed.get(this) ?? new Set();
        set.add(target);
        r.observed.set(this, set);
        return super.observe(target, ...rest);
      }
      unobserve(target) {
        r.observed.get(this)?.delete(target);
        return super.unobserve(target);
      }
      disconnect() {
        r.observed.delete(this);
        return super.disconnect();
      }
    };
  }
  try {
    new PerformanceObserver((list) => (r.longTasks += list.getEntries().length)).observe({
      type: 'longtask',
    });
  } catch {
    /* not supported (Firefox, WebKit) */
  }
  window.__snapshot = () => ({
    rafPending: r.rafPending.size,
    timeouts: r.timeouts.size,
    intervals: r.intervals.size,
    observedTargets: [...r.observed.values()].reduce((n, s) => n + s.size, 0),
    observers: [...r.observed.entries()]
      .filter(([, s]) => s.size > 0)
      .map(([o, s]) => `${o.constructor.name}:${[...s].map((t) => t.nodeName ?? '?').join(',')}`),
    animations: document
      .getAnimations()
      .filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length,
    domElements: document.getElementsByTagName('*').length,
  });
  // Library frames only: counts callbacks that ran in a window, excluding the harness's own sampler.
  window.__idleFrames = (ms) =>
    new Promise((done) => {
      const start = r.rafRuns;
      window.__rawTimeout(() => done(r.rafRuns - start), ms);
    });
  window.__frameIntervals = (ms) =>
    new Promise((done) => {
      const out = [];
      let last = null;
      const until = performance.now() + ms;
      const loop = (t) => {
        if (last !== null) out.push(t - last);
        last = t;
        if (t < until) window.__rawRaf(loop);
        else done(out);
      };
      window.__rawRaf(loop);
    });
};

const engines = { chromium, firefox, webkit };
const browser = await engines[BROWSER].launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.setContent(
  '<!doctype html><html><body style="margin:0"><main id="app"></main></body></html>',
);
// Installed before the bundle is added, so every library call goes through it.
await page.evaluate(instrument);
await page.addScriptTag({ content: bundle.outputFiles[0].text });
await page.waitForFunction(() => window.perf);

const cdp = BROWSER === 'chromium' ? await context.newCDPSession(page) : null;
if (cdp) await cdp.send('Performance.enable');
const metrics = async () => {
  if (!cdp) return {};
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const { metrics: list } = await cdp.send('Performance.getMetrics');
  const get = (n) => list.find((m) => m.name === n)?.value;
  return {
    heapUsedBytes: usedSize,
    nodes: get('Nodes'),
    jsEventListeners: get('JSEventListeners'),
    layoutCount: get('LayoutCount'),
    recalcStyleCount: get('RecalcStyleCount'),
    scriptDurationS: get('ScriptDuration'),
    taskDurationS: get('TaskDuration'),
  };
};
const snapshot = async () => ({
  ...(await page.evaluate(() => window.__snapshot())),
  ...(await metrics()),
});
const percentile = (values, p) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(
    sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(2),
  );
};
const distribution = (values) => ({
  frames: values.length,
  p50: percentile(values, 50),
  p95: percentile(values, 95),
  p99: percentile(values, 99),
  max: percentile(values, 100),
  over50ms: values.filter((v) => v > 50).length,
});

const report = {
  harness: 'scripts/perf/lifecycle.mjs',
  date: new Date().toISOString(),
  environment: {
    os: `${platform()} ${release()} ${arch()}`,
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    memoryGB: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    browser: `${BROWSER} ${browser.version()}`,
    headless: true,
    angular: angularVersion,
    library: `${libraryVersion} (${DIST.replace(ROOT + '/', '')})`,
    viewport: '1280x800',
  },
  scenarios: {},
};

// ── A. Reactive dashboard ────────────────────────────────────────────────────────────────────────
async function dashboard(count) {
  await page.evaluate((n) => {
    window.__tiles = [];
    window.__tileCount = n;
    window.__dash = window.perf.mount(window.perf.Dashboard, document.getElementById('app'));
  }, count);
  const setupMs = await page.evaluate(() => performance.now());
  // Retarget every tile every 250 ms for 4 s while sampling frame intervals.
  const intervals = await page.evaluate(async () => {
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      window.__tiles.forEach((t, i) => t.source.set((n * 37 + i * 13) % 100));
      window.perf.tick();
    }, 250);
    const out = await window.__frameIntervals(4000);
    clearInterval(timer);
    return out;
  });
  // Settle, then count library frames over 2 s of idleness.
  await page.waitForTimeout(1500);
  const idleFrames = await page.evaluate(() => window.__idleFrames(2000));
  const finite = await page.evaluate(() =>
    window.__tiles.every((t) => Number.isFinite(t.spring()) && Number.isFinite(t.alpha())),
  );
  await page.evaluate(() => window.__dash.destroy());
  await page.waitForTimeout(100);
  const after = await snapshot();
  check(idleFrames === 0, `dashboard(${count}): ${idleFrames} frames while idle`);
  check(finite, `dashboard(${count}): non-finite value`);
  check(
    after.rafPending === 0,
    `dashboard(${count}): ${after.rafPending} frames pending after destroy`,
  );
  void setupMs;
  return {
    tiles: count,
    frameIntervalsMs: distribution(intervals),
    idleFramesIn2s: idleFrames,
    finite,
    afterDestroy: after,
  };
}

// ── C. Concurrent springs (same tiles, all retargeted at once, measuring the transition) ─────────
async function springs(count) {
  await page.evaluate((n) => {
    window.__tiles = [];
    window.__tileCount = n;
    window.__dash = window.perf.mount(window.perf.Dashboard, document.getElementById('app'));
  }, count);
  const before = cdp ? (await cdp.send('Performance.getMetrics')).metrics : [];
  const result = await page.evaluate(async () => {
    const longBefore = window.__res.longTasks;
    const t0 = performance.now();
    window.__tiles.forEach((t) => t.source.set(100));
    window.perf.tick();
    const setupMs = performance.now() - t0;
    const intervals = await window.__frameIntervals(1500);
    return { setupMs, intervals, longTasks: window.__res.longTasks - longBefore };
  });
  const afterM = cdp ? (await cdp.send('Performance.getMetrics')).metrics : [];
  const delta = (name) => {
    const a = before.find((m) => m.name === name)?.value;
    const b = afterM.find((m) => m.name === name)?.value;
    return a === undefined || b === undefined ? null : Number((b - a).toFixed(4));
  };
  await page.evaluate(() => window.__dash.destroy());
  return {
    springs: count,
    retargetSetupMs: Number(result.setupMs.toFixed(3)),
    frameIntervalsMs: distribution(result.intervals),
    longTasks: cdp ? result.longTasks : 'n/a',
    scriptSeconds: delta('ScriptDuration'),
    layouts: delta('LayoutCount'),
    styleRecalcs: delta('RecalcStyleCount'),
  };
}

// ── B/E/G. Mount/destroy of a feature view with every directive family ──────────────────────────
async function mountDestroy(cycles) {
  const baseline = await snapshot();
  const samples = [{ cycle: 0, ...baseline }];
  const every = Math.max(1, Math.floor(cycles / 10));
  const t0 = Date.now();
  for (let done = 0; done < cycles; done += every) {
    const batch = Math.min(every, cycles - done);
    await page.evaluate(async (batch) => {
      const app = document.getElementById('app');
      const views = [window.perf.Feature, window.perf.ViewA, window.perf.ViewB];
      for (let i = 0; i < batch; i += 1) {
        const view = window.perf.mount(views[i % 3], app);
        if (i % 3 === 0) {
          const run = view.ref.instance.start(view.ref.location.nativeElement);
          window.perf.tick();
          // Half of the cycles destroy mid-run, half after the first frame.
          if (i % 2 === 0) await new Promise((r) => window.__rawRaf(r));
          view.destroy();
          await run;
        } else {
          await new Promise((r) => window.__rawRaf(r));
          view.destroy();
        }
      }
    }, batch);
    await page.waitForTimeout(400);
    samples.push({ cycle: done + batch, ...(await snapshot()) });
  }
  const last = samples.at(-1);
  check(last.rafPending === 0, `mount: ${last.rafPending} frames pending after ${cycles} cycles`);
  check(last.timeouts === 0, `mount: ${last.timeouts} timers pending`);
  check(last.intervals === 0, `mount: ${last.intervals} intervals left`);
  check(
    last.observedTargets === baseline.observedTargets,
    `mount: observed targets ${baseline.observedTargets} → ${last.observedTargets}`,
  );
  check(last.animations === 0, `mount: ${last.animations} animations left`);
  check(
    last.domElements === baseline.domElements,
    `mount: DOM grew from ${baseline.domElements} to ${last.domElements}`,
  );
  return { cycles, durationS: (Date.now() - t0) / 1000, samples };
}

// ── D. Suspended frames (hidden tab) and resume ──────────────────────────────────────────────────
async function hidden() {
  await page.evaluate(() => {
    window.__tiles = [];
    window.__tileCount = 1;
    window.__dash = window.perf.mount(window.perf.Dashboard, document.getElementById('app'));
    window.__tiles[0].source.set(100);
    window.perf.tick();
  });
  await page.waitForTimeout(120);
  const atSuspend = await page.evaluate(() => {
    window.__suspend();
    return window.__tiles[0].spring();
  });
  await page.waitForTimeout(3000);
  // The source changes while suspended too, as a dashboard poll would.
  const resumed = await page.evaluate(
    () =>
      new Promise((done) => {
        const spring = window.__tiles[0].spring;
        const heldValue = spring();
        window.__tiles[0].source.set(40);
        window.perf.tick();
        const trace = [];
        const sample = () => {
          trace.push(spring());
          if (trace.length < 120) window.__rawRaf(sample);
          else done({ heldValue, trace });
        };
        window.__resume();
        window.__rawRaf(sample);
      }),
  );
  const firstMoved = resumed.trace.find((v) => v !== resumed.heldValue);
  const finite = resumed.trace.every(Number.isFinite);
  const settled = resumed.trace.at(-1);
  const idle = await page.evaluate(() => window.__idleFrames(1000));
  await page.evaluate(() => window.__dash.destroy());
  check(resumed.heldValue === atSuspend, 'hidden: value changed while suspended');
  check(finite, 'hidden: non-finite value');
  check(settled === 40, `hidden: settled at ${settled}`);
  check(firstMoved !== 40, 'hidden: jumped to the target on resume');
  check(idle === 0, `hidden: ${idle} frames after settling`);
  return {
    method:
      'In-page RAF suspension for 3 s (frames held, delivered on resume with real timestamps); ' +
      'source retargeted 100 → 40 while suspended. Playwright keeps pages visible, so a real ' +
      'visibilitychange is not exercised here.',
    valueAtSuspend: Number(atSuspend.toFixed(3)),
    valueOnResume: Number(resumed.heldValue.toFixed(3)),
    firstFrameAfterResume: firstMoved === undefined ? null : Number(firstMoved.toFixed(3)),
    framesToSettle: resumed.trace.indexOf(40),
    settledAt: settled,
    finite,
    libraryFramesIn1sAfterSettle: idle,
  };
}

// ── H. Smooth scroll vs native input ─────────────────────────────────────────────────────────────
async function scroll() {
  await page.evaluate(() => {
    const app = document.getElementById('app');
    app.innerHTML =
      '<div style="height:6000px;position:relative">' +
      '<a id="far" href="#" style="position:absolute;top:4500px">far link</a>' +
      '<div id="sideways" style="position:absolute;top:100px;width:300px;overflow-x:auto"><div style="width:2000px;height:50px"></div></div>' +
      '</div>';
    document.documentElement.scrollTop = 0;
  });
  const root = () => page.evaluate(() => document.documentElement.scrollTop);
  const nativeWheel = await (async () => {
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(400);
    const y = await root();
    await page.evaluate(() => (document.documentElement.scrollTop = 0));
    return y;
  })();

  await page.evaluate(() => window.perf.smooth().init());
  await page.waitForTimeout(100);
  const idleFrames = await page.evaluate(() => window.__idleFrames(2000));

  const settle = await page.evaluate(
    () =>
      new Promise((done) => {
        const t0 = performance.now();
        document.documentElement.dispatchEvent(
          new WheelEvent('wheel', { deltaY: 600, bubbles: true, cancelable: true }),
        );
        // Settled = at the target with the loop stopped (no frame pending).
        const poll = () => {
          if (document.documentElement.scrollTop === 600 && window.__res.rafPending.size === 0)
            done(performance.now() - t0);
          else if (performance.now() - t0 > 5000) done(null);
          else window.__rawRaf(poll);
        };
        window.__rawRaf(poll);
      }),
  );
  const framesAfterSettle = await page.evaluate(() => window.__idleFrames(1000));

  const prevented = await page.evaluate(() => {
    const fire = (init) => {
      const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
      document.documentElement.dispatchEvent(e);
      return e.defaultPrevented;
    };
    return {
      vertical: fire({ deltaY: 10 }),
      ctrlZoom: fire({ deltaY: 10, ctrlKey: true }),
      horizontal: fire({ deltaX: 50, deltaY: 2 }),
      lineMode: fire({ deltaY: 3, deltaMode: 1 }),
    };
  });
  await page.waitForTimeout(1500);

  // Keyboard: PageDown/End are native; the loop must not snap them back.
  await page.evaluate(() => {
    document.documentElement.scrollTop = 0;
    document.body.tabIndex = -1;
    document.body.focus();
  });
  await page.waitForTimeout(200);
  await page.keyboard.press('PageDown');
  await page.waitForTimeout(600);
  const afterPageDown = await root();
  await page.keyboard.press('End');
  await page.waitForTimeout(800);
  const afterEnd = await root();

  // Focus-induced scroll and programmatic scroll.
  await page.evaluate(() => (document.documentElement.scrollTop = 0));
  await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById('far').focus());
  await page.waitForTimeout(600);
  const afterFocus = await root();
  await page.evaluate(() => window.scrollTo(0, 1234));
  await page.waitForTimeout(600);
  const afterProgrammatic = await root();

  await page.evaluate(() => window.perf.smooth().destroy());
  await page.evaluate(() => (document.documentElement.scrollTop = 0));
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(400);
  const nativeAfterDestroy = await root();
  const leftover = await page.evaluate(() => window.__idleFrames(500));
  await page.evaluate(() => (document.getElementById('app').innerHTML = ''));

  check(idleFrames === 0, `scroll: ${idleFrames} frames in 2 s idle`);
  check(framesAfterSettle === 0, `scroll: ${framesAfterSettle} frames after settling`);
  check(!prevented.ctrlZoom, 'scroll: ctrl+wheel (pinch zoom) was prevented');
  check(!prevented.horizontal, 'scroll: horizontal wheel was prevented');
  check(afterPageDown > 300, `scroll: PageDown left scrollTop at ${afterPageDown}`);
  check(afterFocus > 3000, `scroll: focusing a far link left scrollTop at ${afterFocus}`);
  check(
    Math.abs(afterProgrammatic - 1234) < 2,
    `scroll: window.scrollTo ended at ${afterProgrammatic}`,
  );
  check(nativeAfterDestroy > 0, 'scroll: native wheel dead after destroy');
  check(leftover === 0, `scroll: ${leftover} frames after destroy`);
  return {
    nativeWheel600: nativeWheel,
    smoothIdleFramesIn2s: idleFrames,
    smoothSettleMsFor600px: settle === null ? null : Number(settle.toFixed(1)),
    framesIn1sAfterSettle: framesAfterSettle,
    wheelDefaultPrevented: prevented,
    keyboard: { afterPageDown, afterEnd },
    afterFocusFarLink: afterFocus,
    afterProgrammaticScrollTo1234: afterProgrammatic,
    nativeWheelAfterDestroy: nativeAfterDestroy,
    framesAfterDestroy: leftover,
  };
}

// ── F. Long session: dashboard updates + navigation churn + smooth-scroll input ─────────────────
async function session(minutes) {
  await page.evaluate(() => {
    window.__tiles = [];
    window.__tileCount = 50;
    window.__dash = window.perf.mount(window.perf.Dashboard, document.getElementById('app'));
    let n = 0;
    window.__sessionTimer = setInterval(() => {
      n += 1;
      window.__tiles.forEach((t, i) => t.source.set((n * 31 + i * 7) % 100));
      const views = [window.perf.Feature, window.perf.ViewA, window.perf.ViewB];
      const v = window.perf.mount(views[n % 3], document.getElementById('app'));
      if (n % 3 === 0) v.ref.instance.start(v.ref.location.nativeElement);
      window.perf.tick();
      window.__rawTimeout(() => v.destroy(), 600);
    }, 1000);
  });
  const samples = [];
  const t0 = Date.now();
  const end = t0 + minutes * 60_000;
  while (Date.now() < end) {
    await page.waitForTimeout(Math.min(SAMPLE_SECONDS * 1000, Math.max(0, end - Date.now())));
    const frames = await page.evaluate(() => window.__frameIntervals(1000));
    samples.push({
      elapsedS: Math.round((Date.now() - t0) / 1000),
      frameP95: percentile(frames, 95),
      ...(await snapshot()),
    });
  }
  await page.evaluate(() => {
    clearInterval(window.__sessionTimer);
    window.__dash.destroy();
  });
  await page.waitForTimeout(1500);
  const after = await snapshot();
  check(after.rafPending === 0, `session: ${after.rafPending} frames pending at the end`);
  check(after.intervals === 0, `session: ${after.intervals} intervals left`);
  return { minutes, sampleSeconds: SAMPLE_SECONDS, samples, afterTeardown: after };
}

const run = async (name, fn) => {
  if (!SCENARIOS.includes(name)) return;
  const t = Date.now();
  process.stdout.write(`${name}… `);
  report.scenarios[name] = await fn();
  console.log(`${((Date.now() - t) / 1000).toFixed(1)} s`);
};

await run('dashboard', async () => {
  const out = [];
  for (const n of [1, 10, 50, 100]) out.push(await dashboard(n));
  return out;
});
await run('springs', async () => {
  const out = [];
  for (const n of [1, 10, 50, 100, 300]) {
    const runs = [];
    for (let r = 0; r < 5; r += 1) runs.push(await springs(n));
    out.push({
      springs: n,
      runs: runs.length,
      median: runs.sort((a, b) => a.frameIntervalsMs.p95 - b.frameIntervalsMs.p95)[2],
    });
  }
  return out;
});
await run('mount', () => mountDestroy(CYCLES));
await run('hidden', hidden);
await run('scroll', scroll);
if (MINUTES > 0) await run('session', () => session(MINUTES));

report.consoleErrors = consoleErrors;
report.failures = failures;
await browser.close();

const out = option('--json');
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
else console.log(JSON.stringify(report, null, 2));
if (failures.length)
  console.error(`\n${failures.length} invariant(s) failed:\n- ${failures.join('\n- ')}`);
if (ASSERT && (failures.length || consoleErrors.length)) process.exit(1);
