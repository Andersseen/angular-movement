#!/usr/bin/env node
/**
 * Packed-package RUNTIME validation (spec 016).
 *
 * `validate-consumer.mjs` proves the tarball installs and compiles (AOT). It never executes
 * anything. This script does: it builds a small Angular app from `validation/consumer-runtime/`
 * against the **packed tarball**, prerenders it on the server, then loads it in a real Chromium and
 * checks what actually happens — SSR output, hydration, event replay, animations really running,
 * presence, reduced motion, teardown and no-JS rendering — once per supported Angular major. A second,
 * development build of the same app is loaded too: only there does Angular report hydration problems.
 *
 * What this is NOT: Firefox/WebKit coverage (the demo site's e2e covers those against the source
 * alias), a real third-party app, or a performance benchmark. Results are labelled accordingly.
 *
 *   node scripts/validate-consumer-runtime.mjs            # every supported Angular major
 *   node scripts/validate-consumer-runtime.mjs 22         # one major
 *   node scripts/validate-consumer-runtime.mjs 21 --keep  # keep the temp app
 *   node scripts/validate-consumer-runtime.mjs --json out.json   # write the evidence record
 *   node scripts/validate-consumer-runtime.mjs --tarball a.tgz   # test that exact PACKED artifact
 *   node scripts/validate-consumer-runtime.mjs --registry 1.7.0  # test the published REGISTRY one
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { assertRegistryInstall, parseConsumerArgs, supportedMajors } from './lib/consumer-args.mjs';
import { installWithPeerCheck } from './lib/install-with-peer-check.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'validation/consumer-runtime');
const DIST = join(ROOT, 'dist/movement');

const {
  majors,
  keep,
  jsonOut,
  tarball: givenTarball,
  registry,
} = parseConsumerArgs(process.argv.slice(2), supportedMajors(ROOT));
/** SOURCE is the demo site's job; this script labels what it installed as PACKED or REGISTRY. */
const SOURCE = registry ? 'REGISTRY' : 'PACKED';
const TYPESCRIPT_FOR_ANGULAR = { 21: '~5.9.0', 22: '~6.0.0' };

const c = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
};
const info = (m) => console.log(`${c.cyan}›${c.reset} ${m}`);
const ok = (m) => console.log(`${c.green}✓${c.reset} ${m}`);
const bad = (m) => console.log(`${c.red}✗${c.reset} ${m}`);

const run = (cmd, cmdArgs, cwd) =>
  execFileSync(cmd, cmdArgs, { cwd, encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.txt': 'text/plain',
};

/** Static file server with an optional artificial delay for the main bundle. */
function serve(dir, { delayMainMs = 0 } = {}) {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let file = join(dir, url.pathname);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) file = join(dir, 'index.html');
    const body = readFileSync(file);
    const send = () => {
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    };
    if (delayMainMs && url.pathname.endsWith('main.js')) setTimeout(send, delayMainMs);
    else send();
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () =>
      done({ server, url: `http://127.0.0.1:${server.address().port}` }),
    ),
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Collects `[name, passed, detail]` rows for the evidence record. */
function createChecks() {
  const rows = [];
  return {
    rows,
    async check(name, fn) {
      try {
        const detail = await fn();
        rows.push({ name, passed: true, detail: detail ?? '' });
        ok(`  ${name}${detail ? ` ${c.dim}(${detail})${c.reset}` : ''}`);
      } catch (error) {
        rows.push({ name, passed: false, detail: String(error.message ?? error) });
        bad(`  ${name}: ${error.message ?? error}`);
      }
    },
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function poll(page, fn, arg, { timeout = 3000 } = {}) {
  await page.waitForFunction(fn, arg, { timeout });
}

/** Web Animations Movement started on matching elements (CSS transitions are not counted). */
const motionCount = (page, selector) =>
  page.evaluate(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).reduce(
        (n, el) =>
          n +
          el
            .getAnimations()
            .filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length,
        0,
      ),
    selector,
  );

const boxesOf = (page, selector) =>
  page.evaluate(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10);
      }),
    selector,
  );

const hasResidue = (page, selector) =>
  page.evaluate(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).some((el) => {
        const c = getComputedStyle(el);
        const identity =
          ['none', '0px', '0px 0px'].includes(c.translate) &&
          ['none', '1', '1 1'].includes(c.scale);
        return el.style.transformOrigin !== '' || !identity;
      }),
    selector,
  );

/** Resolves once nothing Movement started is running on the matching elements. */
const settle = (page, selector, timeout = 4000) =>
  page.waitForFunction(
    (sel) =>
      Array.from(document.querySelectorAll(sel)).every((el) =>
        el.getAnimations().every((a) => a instanceof CSSTransition || a instanceof CSSAnimation),
      ),
    selector,
    { timeout },
  );

/** Clicks inside the page and reports the boxes before and `frames` animation frames after. */
const clickAndMeasure = (page, clickSelector, boxSelector, frames = 2) =>
  page.evaluate(
    async ({ clickSelector, boxSelector, frames }) => {
      const read = () =>
        Array.from(document.querySelectorAll(boxSelector)).map((el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height];
        });
      const before = read();
      document.querySelector(clickSelector).click();
      for (let i = 0; i < frames; i += 1) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
      return { before, after: read() };
    },
    { clickSelector, boxSelector, frames },
  );

const maxJump = (a, b) =>
  Math.max(...a.map((box, i) => Math.max(...box.map((v, k) => Math.abs(v - b[i][k])))));

const textIs = (page, id, expected) =>
  poll(
    page,
    ([id, expected]) =>
      document.querySelector(`[data-testid="${id}"]`)?.textContent.trim() === expected,
    [id, expected],
    { timeout: 5000 },
  );

async function orchestrationChecks({ page, check, click, errors }) {
  const scope = '[data-testid^="wf-"], [data-testid^="wf-"] *, [data-testid^="palette-"]';
  const box = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-testid="own-box"]');
      const style = getComputedStyle(el);
      return {
        translate: style.translate,
        opacity: style.opacity,
        running: el.getAnimations().length,
      };
    });
  const later = () => page.textContent('[data-testid="own-later"]').then((t) => Number(t.trim()));

  await check('Scope: sequence + parallel barrier reaches the open stage', async () => {
    await click('wf-open-Revenue');
    await textIs(page, 'wf-phase', 'open');
    await settle(page, scope);
    const faded = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-testid="wf-card"]'))
        .map((el) => getComputedStyle(el).opacity)
        .join(),
    );
    assert(faded === '1,1,1', `card opacities ${faded}`);
  });
  await check('Scope: a stale save is discarded when the report changes', async () => {
    await click('wf-save');
    await click('wf-open-Latency');
    await textIs(page, 'wf-phase', 'open');
    await click('wf-open-Errors');
    await click('wf-save');
    await textIs(page, 'wf-save-state', 'failed');
    await textIs(page, 'wf-committed', '');
  });
  await check('Scope: a successful save commits once and closes', async () => {
    await click('wf-open-Revenue');
    await click('wf-save');
    await textIs(page, 'wf-committed', 'Revenue');
    await textIs(page, 'wf-phase', 'closed');
  });
  await check('Scope: 9 rapid toggles end open with a completed run', async () => {
    for (let i = 0; i < 9; i += 1) await click('palette-toggle');
    await textIs(page, 'palette-result', 'completed');
    await textIs(page, 'palette-state', 'open');
    await click('palette-toggle');
    await textIs(page, 'palette-state', 'closed');
  });
  await check('Scope: opacity and x from two scopes coexist', async () => {
    await click('own-coexist');
    await textIs(page, 'own-result', 'a:completed b:completed');
    const state = await box();
    assert(state.translate === '30px' && state.opacity === '0.5', JSON.stringify(state));
  });
  await check('Scope: the newest writer of a property wins; the older run stops', async () => {
    const before = await later();
    await click('own-conflict');
    await textIs(page, 'own-result', 'a:interrupted b:completed');
    const state = await box();
    assert(state.translate === '12px' && state.running === 0, JSON.stringify(state));
    assert((await later()) === before, 'the interrupted run reached its next stage');
  });
  await check('Scope: set() takes every property of the element from a run', async () => {
    const before = await later();
    await click('own-set');
    await textIs(page, 'own-result', 'run:interrupted');
    const state = await box();
    assert(
      state.translate === '5px' && state.opacity === '0.8' && state.running === 0,
      JSON.stringify(state),
    );
    assert((await later()) === before, 'the interrupted run reached its next stage');
  });
  await check('Scope: cancelling a settling spring commits nothing', async () => {
    const before = await box();
    const count = await later();
    await click('own-spring');
    await textIs(page, 'own-result', 'run:cancelled');
    const after = await box();
    assert(
      after.running === 0 && after.translate === before.translate,
      `${before.translate} -> ${after.translate}, running ${after.running}`,
    );
    assert((await later()) === count, 'the cancelled run reached its next stage');
  });
  await check('Scope: 5 destroys mid-run leave no animation and no late work', async () => {
    for (let i = 0; i < 5; i += 1) {
      await click('wf-open-Revenue');
      await click('wf-save');
      await click('palette-toggle');
      await click('wf-mount');
      await page.waitForSelector('[data-testid="wf-panel"]', { state: 'detached' });
      await click('wf-mount');
      await textIs(page, 'wf-phase', 'closed');
    }
    await settle(page, scope);
  });
  await check('Scope: no errors during orchestration', () => {
    assert(errors.length === 0, errors.join(' | '));
  });
}

/**
 * The routed catalog page: prerendered on its own URL, reached by client navigation, left again, and
 * with the whole library disabled. `devUrl` serves the development build.
 */
async function routeChecks({ browser, check, url, devUrl, distDir }) {
  const html = readFileSync(join(distDir, 'catalog/index.html'), 'utf8');
  const hydrated = (page) => textIs(page, 'hydrated', 'client');
  const click = (page, id) => page.locator(`[data-testid="${id}"]`).click();
  const open = async (context, target) => {
    const page = await context.newPage();
    const problems = [];
    const log = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => {
      log.push(m.text());
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
    });
    await page.goto(target);
    await hydrated(page);
    return { page, problems, log };
  };
  const once = (tree, text) => tree.split(text).length === 2;
  const context = await browser.newContext();

  await check('Route SSR: /catalog is prerendered with its text once and nothing hidden', () => {
    for (const text of ['Autumn catalog', 'Everything ships tomorrow', 'Pick Item 4'])
      assert(once(html, text), `"${text}" appears ${html.split(text).length - 1} times`);
    const page = html.slice(html.indexOf('data-testid="catalog"'));
    assert(!/style="[^"]*opacity:\s*0[;"]/.test(page), 'an element is server-rendered invisible');
  });

  await check('Route hydration (development build): nothing skipped, no warnings', async () => {
    const summaries = [];
    for (const path of ['/', '/catalog']) {
      const { page, problems, log } = await open(context, devUrl + path);
      await page.waitForTimeout(500);
      const summary = log.find((line) => /Angular hydrated \d+ component/.test(line));
      assert(summary, `${path}: Angular reported no hydration: ${log.join(' | ')}`);
      assert(/\b0 component\(s\) were skipped/.test(summary), `${path}: ${summary}`);
      assert(problems.length === 0, `${path}: ${problems.join(' | ')}`);
      summaries.push(`${path} ${summary.match(/hydrated \d+ component\(s\)/)[0]}`);
      await page.close();
    }
    return summaries.join(', ');
  });

  const { page, problems } = await open(context, `${url}/catalog`);
  await check('Route hydration: text exposed once, content visible, directives alive', async () => {
    await page.waitForSelector('[data-testid="cat-title"] span[aria-hidden="true"]');
    const tree = await page.locator('[data-testid="catalog"]').ariaSnapshot();
    assert(once(tree, 'Autumn catalog'), tree);
    assert(once(tree, 'Everything ships tomorrow'), tree);
    assert((await page.locator('[data-testid="cat-item"]').count()) === 4, 'items duplicated');
    await click(page, 'cat-pick-3');
    await textIs(page, 'cat-meter', '3');
    await page.waitForSelector('[data-testid="cat-aside"]');
    // Mapped from the spring by moveTransform over ['0.5rem', '+4rem'], once it is at rest.
    await poll(
      page,
      () => document.querySelector('[data-testid="cat-meter"]').style.width === '3.125rem',
    );
  });

  await check('Keyed list under rapid filtering keeps one element per item', async () => {
    for (let i = 0; i < 7; i += 1) await click(page, 'cat-filter');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-testid="cat-item"]').length === 2,
    );
    await click(page, 'cat-filter');
    await page.waitForFunction(
      () => document.querySelectorAll('[data-testid="cat-item"]').length === 4,
    );
  });

  await check(
    'Route transitions: 10 round trips leave no element, animation or frame',
    async () => {
      await page.evaluate(() => {
        const native = window.requestAnimationFrame.bind(window);
        window.__frames = 0;
        window.requestAnimationFrame = (callback) => {
          window.__frames += 1;
          return native(callback);
        };
      });
      for (let i = 0; i < 10; i += 1) {
        // Leaves while entrances, the loop, a spring and a dynamically created component are running.
        await click(page, 'cat-toast');
        await click(page, `cat-pick-${(i % 4) + 1}`);
        await click(page, 'nav-home');
        await page.waitForSelector('[data-testid="catalog"]', { state: 'detached' });
        await click(page, 'nav-catalog');
        await page.waitForSelector('[data-testid="cat-title"] span[aria-hidden="true"]');
        assert((await page.locator('[data-testid="catalog"]').count()) === 1, 'page duplicated');
      }
      await click(page, 'nav-home');
      await page.waitForSelector('[data-testid="catalog"]', { state: 'detached' });
      await page.waitForFunction(() => document.getAnimations().length === 0);
      await page.waitForTimeout(200);
      const frames = await page.evaluate(async () => {
        const before = window.__frames;
        await new Promise((done) => setTimeout(done, 400));
        return window.__frames - before;
      });
      assert(frames === 0, `${frames} frame(s) requested after leaving the route`);
      assert(problems.length === 0, problems.join(' | '));
    },
  );
  await context.close();

  await check('Kill switch: /catalog works, shows everything and never animates', async () => {
    const off = await browser.newContext();
    const { page: still, problems: found } = await open(off, `${url}/catalog?motion=off`);
    await click(still, 'cat-pick-2');
    await textIs(still, 'cat-meter', '2');
    await click(still, 'cat-toast');
    await still.waitForSelector('[data-testid="toast"]');
    const state = await still.evaluate(() => ({
      running: document.getAnimations().length,
      hidden: Array.from(document.querySelectorAll('[data-testid="catalog"] *'))
        .filter((el) => getComputedStyle(el).opacity === '0')
        .map((el) => el.outerHTML.slice(0, 80)),
    }));
    assert(state.running === 0, `${state.running} animation(s) running`);
    assert(state.hidden.length === 0, `hidden: ${state.hidden.join(' ')}`);
    await click(still, 'nav-home');
    await still.waitForSelector('[data-testid="catalog"]', { state: 'detached' });
    assert(found.length === 0, found.join(' | '));
    await off.close();
  });
}

/** `hydratedEntrances` (spec 032): what the server painted never disappears, the rest still enters. */
async function hydratedEntranceChecks({ browser, check, url }) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  // The faintest anything painted by the server ever gets, and everything that is animated.
  await context.addInitScript(() => {
    window.__faintest = 1;
    window.__animated = [];
    const native = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const id = this.closest('[data-testid]')?.dataset.testid;
      // The shell around the route keeps the default and does replay its entrances.
      if (id?.startsWith('hyd')) window.__animated.push(id);
      return native.apply(this, args);
    };
    const sample = () => {
      for (const el of document.querySelectorAll('[data-painted], [data-painted] *')) {
        const opacity = Number(getComputedStyle(el).opacity);
        if (opacity >= window.__faintest) continue;
        window.__faintest = opacity;
        window.__faintestHtml = el.outerHTML.slice(0, 160);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  const open = async (path) => {
    const page = await context.newPage();
    await page.goto(url + path);
    await textIs(page, 'hydrated', 'client');
    await page.waitForTimeout(500);
    return page;
  };
  const click = (page, id) => page.locator(`[data-testid="${id}"]`).click();
  const animated = (page, id) => poll(page, (name) => window.__animated.includes(name), id);

  await check("Hydrated entrances: by default they hide what was painted ('play')", async () => {
    const page = await open('/hydrated-play');
    const faintest = await page.evaluate(() => window.__faintest);
    assert(faintest < 0.5, `expected the entrance to replay, faintest opacity ${faintest}`);
    await page.close();
  });

  const page = await open('/hydrated');
  await check("Hydrated entrances: 'skip' never hides or animates what was painted", async () => {
    const seen = await page.evaluate(() => [
      window.__faintest,
      window.__animated,
      window.__faintestHtml,
    ]);
    assert(seen[0] === 1, `opacity ${seen[0]}: ${seen[2]}`);
    assert(seen[1].length === 0, `animated: ${seen[1].join(', ')}`);
  });
  await check(
    "Hydrated entrances: with 'skip', state changes, exits and new elements animate",
    async () => {
      await click(page, 'hyd-change');
      await animated(page, 'hyd-state');
      await click(page, 'hyd-add');
      await animated(page, 'hyd-added');
      await click(page, 'hyd-close');
      await animated(page, 'hyd-exit');
      await page.waitForSelector('[data-testid="hyd-exit"]', { state: 'detached' });
    },
  );
  await check("Hydrated entrances: 'skip' covers a @defer block hydrated later", async () => {
    await click(page, 'hyd-defer');
    await animated(page, 'hyd-opened');
    const replayed = await page.evaluate(() => window.__animated.includes('hyd-defer'));
    assert(!replayed, 'the deferred block entered again');
  });
  await check(
    "Hydrated entrances: with 'skip', what is further down enters when reached",
    async () => {
      const early = await page.evaluate(() => window.__animated.filter((id) => id.includes('far')));
      assert(early.length === 0, 'animated before it was reached');
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await animated(page, 'hyd-far');
      await animated(page, 'hyd-far-text');
      await poll(
        page,
        () => getComputedStyle(document.querySelector('[data-testid="hyd-far"]')).opacity === '1',
      );
    },
  );
  await context.close();
}

async function runBrowserChecks({ distDir, devDir, major, versions, features }) {
  const { orchestration, hydratedEntrances } = features;
  const { check, rows } = createChecks();
  const browser = await chromium.launch();
  const { server, url } = await serve(distDir);

  try {
    // --- Server output (read straight from the prerendered file) --------------------------------
    const html = readFileSync(join(distDir, 'index.html'), 'utf8');
    await check('SSR: prerendered HTML contains the app content', () => {
      assert(html.includes('Packed runtime'), 'title text missing from prerendered HTML');
      assert(html.includes('data-testid="row-1"'), 'initial keyed row not server-rendered');
      assert(html.includes('A 👨‍👩‍👧‍👦 e\u0301 東京'), 'moveText source text not server-rendered');
      return 'title + row-1 present';
    });
    await check('SSR: hydration annotations are present', () => {
      assert(/ng-server-context=/.test(html), 'ng-server-context missing');
      assert(/\bngh="/.test(html), 'ngh hydration markers missing');
    });
    await check('SSR: content is not hidden by inline styles before hydration', () => {
      assert(
        !/data-testid="row-1"[^>]*style="[^"]*opacity/.test(html),
        'row-1 server HTML carries inline opacity',
      );
      assert(!/data-testid="title"[^>]*style=/.test(html), 'title carries inline style');
    });
    await check('SSR: server-only branch is not rendered (panel closed, spinner unmounted)', () => {
      assert(!html.includes('data-testid="panel"'), 'panel rendered on server');
      assert(!html.includes('data-testid="spinner"'), 'spinner rendered on server');
    });

    // --- Normal browser context ----------------------------------------------------------------
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });

    await page.goto(url);
    await check('Hydration: app hydrates (afterNextRender marks the client)', async () => {
      await page.waitForFunction(
        () => document.querySelector('[data-testid="hydrated"]')?.textContent === 'client',
        undefined,
        { timeout: 8000 },
      );
    });

    await check('Presence: enter plays a real animation and ends fully visible', async () => {
      await page.click('[data-testid="toggle"]');
      await page.waitForSelector('[data-testid="panel"]');
      const running = await page.evaluate(
        () => document.querySelector('[data-testid="panel"]').getAnimations().length,
      );
      assert(running > 0, 'no Web Animation running on the entering panel');
      await poll(page, () => {
        const el = document.querySelector('[data-testid="panel"]');
        return el.getAnimations().length === 0 && getComputedStyle(el).opacity === '1';
      });
      return `${running} animation(s) while entering`;
    });

    await check('Presence: leave keeps the node mounted, then removes it', async () => {
      await page.click('[data-testid="toggle"]');
      const stillMounted = await page.evaluate(
        () => !!document.querySelector('[data-testid="panel"]'),
      );
      assert(stillMounted, 'panel removed synchronously instead of after its leave animation');
      await page.waitForSelector('[data-testid="panel"]', { state: 'detached', timeout: 3000 });
    });

    await check('Interaction: moveWhileHover scales the card (real pointer hover)', async () => {
      await page.hover('[data-testid="card"]');
      await poll(page, () => {
        const el = document.querySelector('[data-testid="card"]');
        const s = getComputedStyle(el);
        return (
          (s.scale !== 'none' && parseFloat(s.scale) > 1.1) || /matrix\(1\.[1-9]/.test(s.transform)
        );
      });
    });

    await check('Reactive state: [moveAnimation] follows a signal change', async () => {
      await page.click('[data-testid="flip"]');
      await poll(
        page,
        () => getComputedStyle(document.querySelector('[data-testid="state"]')).opacity === '1',
      );
    });

    await check(
      'Keyed list: added row enters; removed row leaves after its animation',
      async () => {
        await page.click('[data-testid="add"]');
        await page.waitForSelector('[data-testid="row-2"]');
        await page.click('[data-testid="remove-1"]');
        assert(
          await page.evaluate(() => !!document.querySelector('[data-testid="row-1"]')),
          'row removed synchronously',
        );
        await page.waitForSelector('[data-testid="row-1"]', { state: 'detached', timeout: 3000 });
      },
    );

    // The packed artifact, not the source alias: a drag must track the pointer exactly on every
    // repeat (spec 020). Alternating pairs of same-direction drags make a double-counted
    // displacement accumulate instead of cancelling out.
    await check(
      'Repeated moveDrag: 12 consecutive drags track the pointer with no drift',
      async () => {
        const centre = () =>
          page.evaluate(() => {
            const r = document.querySelector('[data-testid="drag"]').getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          });
        const settled = async () => {
          let previous = await centre();
          for (let i = 0; i < 100; i += 1) {
            await sleep(40);
            const current = await centre();
            if (Math.hypot(current.x - previous.x, current.y - previous.y) < 0.05) return current;
            previous = current;
          }
          return previous;
        };

        let worst = 0;
        for (let i = 0; i < 12; i += 1) {
          const sign = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
          const before = await settled();
          await page.mouse.move(before.x + 6, before.y + 4);
          await page.mouse.down();
          const pressed = await settled();
          await page.mouse.move(before.x + 6 + sign * 30, before.y + 4 + sign * 18, { steps: 6 });
          const held = await centre();
          await page.mouse.up();
          const released = await settled();

          const pressJump = Math.hypot(pressed.x - before.x, pressed.y - before.y);
          const follow = Math.hypot(held.x - pressed.x - sign * 30, held.y - pressed.y - sign * 18);
          const releaseJump = Math.hypot(released.x - held.x, released.y - held.y);
          worst = Math.max(worst, pressJump, follow, releaseJump);
          assert(
            pressJump < 1.5 && follow < 1.5 && releaseJump < 1.5,
            `drag ${i}: press jump ${pressJump.toFixed(1)}, follow error ${follow.toFixed(1)}, release jump ${releaseJump.toFixed(1)} px`,
          );
        }
        return `worst error ${worst.toFixed(2)} px`;
      },
    );

    // --- Layout motion (spec 021): two consumer workflows + composition, on the packed tarball ----
    const CARD = '[data-testid="dash-card"]';
    const click = (id) =>
      page.evaluate((i) => document.querySelector(`[data-testid="${i}"]`).click(), id);

    await check('Layout dashboard: hydration starts no FLIP and cards are laid out', async () => {
      await settle(page, CARD);
      assert((await boxesOf(page, CARD)).length === 6, 'expected six dashboard cards');
      return 'no layout animation after hydration';
    });

    await check(
      'Layout dashboard: 12 un-awaited column/filter/expand toggles (4 each) return to the exact grid',
      async () => {
        await settle(page, CARD);
        const original = await boxesOf(page, CARD);
        for (let i = 0; i < 12; i += 1) {
          await click(['dash-cols', 'dash-filter', 'dash-expand'][i % 3]);
        }
        await settle(page, CARD);
        assert(!(await hasResidue(page, CARD)), 'residual translate/scale/origin on a card');
        const after = await boxesOf(page, CARD);
        assert(
          JSON.stringify(after) === JSON.stringify(original),
          `cards did not return: ${JSON.stringify(original[0])} vs ${JSON.stringify(after[0])}`,
        );
        return `${original.length} cards, 12 changes`;
      },
    );

    await check(
      'Layout dashboard: a change mid-FLIP continues from the visible position',
      async () => {
        await settle(page, CARD);
        await click('dash-cols');
        // Mid-flight, not at time zero: a change landing at t=0 would be trivially continuous.
        await page.waitForFunction(
          (sel) =>
            document
              .querySelector(sel)
              .getAnimations()
              .some((a) => a.currentTime > 90),
          CARD,
        );
        const { before, after } = await clickAndMeasure(page, '[data-testid="dash-cols"]', CARD);
        const jump = maxJump(before, after);
        assert(
          jump < 24,
          `cards jumped ${jump.toFixed(1)} px when the layout changed mid-FLIP: ` +
            before
              .map((b, i) => `#${i} ${b.map(Math.round)} -> ${after[i].map(Math.round)}`)
              .join('; '),
        );
        await settle(page, CARD);
        return `${jump.toFixed(1)} px in two frames`;
      },
    );

    await check(
      'Layout dashboard: insert, remove and reorder keep identity and settle',
      async () => {
        await settle(page, CARD);
        await page.evaluate(() =>
          document
            .querySelector('[data-testid="dash-card"][data-id="2"]')
            .setAttribute('data-mark', 'kept'),
        );
        await click('dash-add');
        await click('dash-add');
        await click('dash-shuffle');
        await click('dash-remove');
        await click('dash-remove');
        await click('dash-shuffle');
        await settle(page, CARD);
        const count = (await boxesOf(page, CARD)).length;
        assert(count === 6, `expected 6 cards after +2 −2, found ${count}`);
        assert(
          await page.evaluate(() => !!document.querySelector('[data-mark="kept"]')),
          'a surviving card was recreated instead of moved',
        );
        assert(!(await hasResidue(page, CARD)), 'residue after insert/remove/reorder');
      },
    );

    await check(
      'Layout dashboard: scrolling the page between renders is not layout movement',
      async () => {
        await settle(page, CARD);
        await page.evaluate(() =>
          document.querySelector('[data-testid="dash-grid"]').scrollIntoView(),
        );
        await page.evaluate(() => window.scrollBy(0, 60));
        await click('dash-add');
        await page.waitForFunction(
          () => document.querySelectorAll('[data-testid="dash-card"]').length === 7,
        );
        const running = await motionCount(page, `${CARD}:not(:last-child)`);
        await click('dash-remove');
        await settle(page, CARD);
        assert(running === 0, `${running} animation(s) started by scrolling alone`);
      },
    );

    const SHARED_DETAIL = '[data-testid="shared-detail"]';
    await check(
      'Shared card/detail: the detail starts on its card and lands on its natural box',
      async () => {
        await page.evaluate(() =>
          document.querySelector('[data-testid="shared-grid"]').scrollIntoView(),
        );
        const cardBox = (await boxesOf(page, '[data-testid="shared-card-2"]'))[0];
        const { after } = await page.evaluate(async () => {
          document.querySelector('[data-testid="shared-card-2"]').click();
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r(null))),
          );
          const r = document.querySelector('[data-testid="shared-detail"]').getBoundingClientRect();
          return { after: [r.x, r.y, r.width, r.height] };
        });
        await settle(page, SHARED_DETAIL);
        const natural = (await boxesOf(page, SHARED_DETAIL))[0];
        const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
        assert(
          dist(after, cardBox) < dist(after, natural) * 0.6,
          `detail did not start from its card: ${after.map(Math.round)} vs card ${cardBox.map(Math.round)}`,
        );
        assert(natural[2] > cardBox[2] * 2, 'detail did not reach its natural width');
        assert(!(await hasResidue(page, SHARED_DETAIL)), 'residue on the detail');
      },
    );

    await check('Shared card/detail: focus follows the application on open and close', async () => {
      const focused = () =>
        page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
      await page.waitForFunction(
        () => document.activeElement?.getAttribute('data-testid') === 'shared-close',
      );
      assert((await focused()) === 'shared-close', 'close button not focused after open');
      await click('shared-close');
      await page.waitForFunction(
        () => document.activeElement?.getAttribute('data-testid') === 'shared-card-2',
      );
    });

    await check(
      'Shared card/detail: rapid A/B/A/C opens leave one detail, no ghost, no residue',
      async () => {
        for (const id of [1, 2, 1, 3]) await click(`shared-card-${id}`);
        await settle(page, '[data-testid^="shared"]');
        const details = (await boxesOf(page, SHARED_DETAIL)).length;
        assert(details === 1, `${details} detail surfaces`);
        assert(!(await hasResidue(page, '[data-testid^="shared"]')), 'residue after A/B/A/C');
        await click('shared-close');
        await settle(page, '[data-testid^="shared"]');
        assert(
          (await boxesOf(page, '[data-testid^="shared-card-"]')).length === 3,
          'cards not restored',
        );
      },
    );

    await check('Shared card/detail: destroying the host mid-handover throws nothing', async () => {
      const before = errors.length;
      await click('shared-card-1');
      await click('toggle'); // unrelated re-render while the handover runs
      await click('toggle');
      await click('shared-close');
      await settle(page, '[data-testid^="shared"]');
      assert(errors.length === before, errors.slice(before).join(' | '));
    });

    const ITEM = '[data-testid="composed-item"]';
    const GRID = '[data-testid="composed-grid"]';
    /** Offset of the item from its layout cell: the part of its position that is not layout. */
    const displacement = () =>
      page.evaluate(
        ({ ITEM, GRID }) => {
          const el = document.querySelector(ITEM);
          const g = document.querySelector(GRID).getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return [r.x - g.x - el.offsetLeft, r.y - g.y - el.offsetTop].map(
            (v) => Math.round(v * 10) / 10,
          );
        },
        { ITEM, GRID },
      );

    await check('Layout + hover: a held hover scale is not a layout change', async () => {
      await page.evaluate(() =>
        document.querySelector('[data-testid="composed-grid"]').scrollIntoView({ block: 'center' }),
      );
      await settle(page, ITEM);
      const box = (await boxesOf(page, ITEM))[0];
      await page.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2);
      await page.waitForFunction(
        (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).scale) > 1.05,
        ITEM,
      );
      await settle(page, ITEM);
      await click('composed-add'); // a render pass while hover is held
      await page.waitForFunction(
        () => document.querySelectorAll('[data-testid="composed-grid"] > div').length === 5,
      );
      const running = await motionCount(page, ITEM);
      assert(running === 0, `${running} animation(s) started on a hovered, unmoved layout host`);
      await page.mouse.move(0, 0);
      await settle(page, ITEM);
    });

    await check(
      'Layout + drag: 10 reflows after a drag keep the drag offset exactly, no drift',
      async () => {
        await settle(page, ITEM);
        let box = (await boxesOf(page, ITEM))[0];
        const x = box[0] + box[2] / 2;
        const y = box[1] + box[3] / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 24, y + 14, { steps: 6 });
        await page.mouse.up();
        await page.mouse.move(0, 0);
        await settle(page, ITEM);
        const offset = await displacement();
        assert(Math.abs(offset[0]) > 10, `drag did not displace the item: ${offset}`);

        for (let i = 0; i < 10; i += 1) {
          await click('composed-cols');
          await settle(page, ITEM);
          const now = await displacement();
          assert(
            Math.abs(now[0] - offset[0]) < 1 && Math.abs(now[1] - offset[1]) < 1,
            `reflow ${i}: drag offset ${offset} became ${now}`,
          );
        }
        assert((await hasResidue(page, ITEM)) === false, 'layout residue after drag + reflow');
        return `offset ${offset} held for 10 reflows`;
      },
    );

    await check(
      'Layout + drag: pressing during a FLIP takes over cleanly and layout keeps working',
      async () => {
        await settle(page, ITEM);
        await click('composed-cols');
        await page.waitForFunction(
          (sel) => document.querySelector(sel).getAnimations().length > 0,
          ITEM,
        );
        const box = (await boxesOf(page, ITEM))[0];
        await page.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2);
        await page.mouse.down();
        await page.mouse.move(box[0] + box[2] / 2 + 10, box[1] + box[3] / 2 + 6, { steps: 4 });
        await page.mouse.up();
        await page.mouse.move(0, 0);
        await settle(page, ITEM);
        assert(
          await page.evaluate(
            (sel) => document.querySelector(sel).style.transformOrigin === '',
            ITEM,
          ),
          'transform-origin still borrowed after the drag preempted the FLIP',
        );
        // Layout must still animate afterwards.
        await click('composed-cols');
        await page.waitForFunction(
          (sel) => document.querySelector(sel).getAnimations().length > 0,
          ITEM,
          { timeout: 2000 },
        );
        await settle(page, ITEM);
      },
    );

    // --- Scoped orchestration (spec 025), only when the installed package has it -----------------
    if (orchestration) await orchestrationChecks({ page, check, click, errors });

    // --- Spec 024: the transform unit contract, grapheme splitting and bare drag -----------------
    await check(
      'Percentage loop: valid keyframes, visible movement, wraps, tears down',
      async () => {
        const warnings = [];
        const onConsole = (m) => {
          if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text());
        };
        page.on('console', onConsole);
        try {
          await click('marquee-toggle');
          await page.waitForSelector('[data-testid="marquee"]');
          const sample = await page.evaluate(async () => {
            const el = document.querySelector('[data-testid="marquee"]');
            el.scrollIntoView({ block: 'center' });
            const keyframes = el.getAnimations()[0].effect.getKeyframes();
            const origin = el.parentElement.getBoundingClientRect().x;
            const offsets = [];
            const start = performance.now();
            while (performance.now() - start < 1500) {
              offsets.push(el.getBoundingClientRect().x - origin);
              await new Promise((r) => setTimeout(r, 50));
            }
            return { offsets, translate: keyframes.map((k) => k.translate), width: el.offsetWidth };
          });
          const text = JSON.stringify(sample.translate);
          assert(!text.includes('NaN') && text.includes('-50%'), `keyframes: ${text}`);
          const { offsets, width } = sample;
          const travel = Math.max(...offsets) - Math.min(...offsets);
          assert(travel > width * 0.3, `moved only ${travel.toFixed(1)} of ${width / 2} px`);
          assert(
            offsets.every((x) => x <= 0.5 && x >= -width / 2 - 0.5),
            `offset left the [-50%, 0] range: ${Math.min(...offsets)}`,
          );
          const wrapped = offsets.some((x, i) => i > 0 && x - offsets[i - 1] > width * 0.25);
          assert(wrapped, 'the loop never restarted');
          await click('marquee-toggle');
          await page.waitForSelector('[data-testid="marquee"]', { state: 'detached' });
          assert(warnings.length === 0, warnings.join(' | '));
          return `${travel.toFixed(0)} px of travel on a ${width} px element`;
        } finally {
          page.off('console', onConsole);
        }
      },
    );

    await check('moveText: one unit per grapheme cluster, accessible text intact', async () => {
      const expected = ['A', '👨‍👩‍👧‍👦', 'e\u0301', '東', '京'];
      // Pass 0 is the hydrated server element; passes 1 and 2 are fresh client mounts.
      for (let i = 0; i < 3; i += 1) {
        if (i > 0) {
          await click('unicode-toggle');
          await page.waitForSelector('[data-testid="unicode"]', { state: 'detached' });
          await click('unicode-toggle');
        }
        await page.waitForSelector('[data-testid="unicode"] span');
        const actual = await page.evaluate(() => {
          const el = document.querySelector('[data-testid="unicode"]');
          return {
            // The innermost boxes: each grapheme sits in its word, inside one hidden container.
            units: Array.from(el.querySelectorAll('span:not(:has(*))'), (s) => s.textContent),
            label: el.getAttribute('aria-label'),
            text: el.textContent,
          };
        });
        assert(
          JSON.stringify(actual.units) === JSON.stringify(expected),
          `units: ${JSON.stringify(actual.units)}`,
        );
        const source = 'A 👨‍👩‍👧‍👦 e\u0301 東京';
        assert(actual.label === source && actual.text === source, `label: ${actual.label}`);
      }
      return `${expected.length} units, hydrated + 2 remounts`;
    });

    await check('moveText on a generic host: bare attribute, text exposed once', async () => {
      await page.waitForSelector('[data-testid="text-generic"] span[aria-hidden="true"]');
      const actual = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="text-generic"]');
        return {
          label: el.getAttribute('aria-label'),
          copy: el.querySelector('[data-move-text-label]')?.textContent ?? null,
        };
      });
      const tree = await page.locator('[data-testid="text-generic"]').ariaSnapshot();
      assert(actual.label === null, `unexpected aria-label ${actual.label}`);
      assert(actual.copy === 'Generic host text', `hidden copy: ${actual.copy}`);
      assert(tree.split('Generic host text').length === 2, `accessibility tree: ${tree}`);
      return tree.replace(/\n/g, ' ');
    });

    await check('Bare moveDrag: 6 same-direction drags total exactly +150 / +60 px', async () => {
      const position = () =>
        page.evaluate(() => {
          const r = document.querySelector('[data-testid="bare-drag"]').getBoundingClientRect();
          return [r.x + window.scrollX, r.y + window.scrollY];
        });
      await page.evaluate(() =>
        document.querySelector('[data-testid="bare-drag"]').scrollIntoView({ block: 'start' }),
      );
      const origin = await position();
      let worst = 0;
      const expectAt = async (gestures, label) => {
        const [x, y] = await position();
        const error = Math.hypot(x - origin[0] - 25 * gestures, y - origin[1] - 10 * gestures);
        worst = Math.max(worst, error);
        assert(error < 1.5, `${label} ${gestures}: off by ${error.toFixed(1)} px`);
      };
      for (let i = 0; i < 6; i += 1) {
        const box = await page.locator('[data-testid="bare-drag"]').boundingBox();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await expectAt(i, 'pointerdown');
        await page.mouse.move(x + 25, y + 10, { steps: 5 });
        await expectAt(i + 1, 'pointermove');
        await page.mouse.up();
        await expectAt(i + 1, 'release');
        await sleep(120);
        await expectAt(i + 1, 'settled');
      }
      await page.mouse.move(0, 0);
      return `worst error ${worst.toFixed(2)} px`;
    });

    await check(
      'Teardown: destroying a looping + hover host leaves no running animations',
      async () => {
        await page.click('[data-testid="mount"]');
        await page.waitForSelector('[data-testid="spinner"]');
        await poll(
          page,
          () => document.querySelector('[data-testid="spinner"]').getAnimations().length > 0,
        );
        await page.click('[data-testid="mount"]');
        await page.waitForSelector('[data-testid="spinner"]', { state: 'detached' });
        await poll(page, () => document.getAnimations().length === 0);
      },
    );

    await check('No console errors or page errors during the whole session', () => {
      assert(errors.length === 0, errors.join(' | '));
    });
    await context.close();

    // --- A second route: hydration warnings, navigation, teardown, kill switch (spec 029) -------
    const dev = await serve(devDir);
    try {
      await routeChecks({ browser, check, url, devUrl: dev.url, distDir });
    } finally {
      dev.server.close();
    }

    if (hydratedEntrances) await hydratedEntranceChecks({ browser, check, url });

    // --- prefers-reduced-motion ----------------------------------------------------------------
    const CARD_SEL = '[data-testid="dash-card"]';
    const reduced = await browser.newContext({ reducedMotion: 'reduce' });
    const rp = await reduced.newPage();
    await rp.goto(url);
    await rp.waitForFunction(
      () => document.querySelector('[data-testid="hydrated"]')?.textContent === 'client',
    );
    await check('Reduced motion: panel appears with no running animations', async () => {
      await rp.click('[data-testid="toggle"]');
      await rp.waitForSelector('[data-testid="panel"]');
      const running = await rp.evaluate(() => document.getAnimations().length);
      assert(running === 0, `${running} animation(s) running under reduced motion`);
      assert(
        (await rp.evaluate(
          () => getComputedStyle(document.querySelector('[data-testid="panel"]')).opacity,
        )) === '1',
        'panel not in its final state',
      );
    });
    await check('Reduced motion: state change applies immediately', async () => {
      await rp.click('[data-testid="flip"]');
      await poll(
        rp,
        () => getComputedStyle(document.querySelector('[data-testid="state"]')).opacity === '1',
        undefined,
        {
          timeout: 800,
        },
      );
      assert(
        (await rp.evaluate(() => document.getAnimations().length)) === 0,
        'animations still running',
      );
    });
    await check(
      'Reduced motion: layout and shared handover apply with no Movement animation',
      async () => {
        const before = await boxesOf(rp, CARD_SEL);
        await rp.evaluate(() => document.querySelector('[data-testid="dash-cols"]').click());
        await rp.waitForFunction(
          (sel) => document.querySelector(sel).getBoundingClientRect().x !== undefined,
          CARD_SEL,
        );
        const running = await motionCount(rp, CARD_SEL);
        assert(running === 0, `${running} layout animation(s) under reduced motion`);
        assert(
          JSON.stringify(await boxesOf(rp, CARD_SEL)) !== JSON.stringify(before),
          'layout did not change',
        );
        await rp.evaluate(() => document.querySelector('[data-testid="shared-card-2"]').click());
        await rp.waitForSelector('[data-testid="shared-detail"]');
        assert((await motionCount(rp, '[data-testid^="shared"]')) === 0, 'handover animated');
      },
    );
    if (orchestration) {
      await check('Reduced motion: a scoped workflow completes every stage', async () => {
        await rp.evaluate(() => document.querySelector('[data-testid="wf-open-Revenue"]').click());
        await rp.evaluate(() => document.querySelector('[data-testid="wf-save"]').click());
        await textIs(rp, 'wf-committed', 'Revenue');
        await textIs(rp, 'wf-phase', 'closed');
        assert((await motionCount(rp, '[data-testid="wf-card"]')) === 0, 'cards animated');
      });
    }
    await reduced.close();

    // --- No JavaScript -------------------------------------------------------------------------
    const nojs = await browser.newContext({ javaScriptEnabled: false });
    const np = await nojs.newPage();
    await np.goto(url);
    await check('No JS: server HTML is readable and visible', async () => {
      assert(await np.locator('[data-testid="title"]').isVisible(), 'title not visible without JS');
      assert(await np.locator('[data-testid="row-1"]').isVisible(), 'row-1 not visible without JS');
      assert(
        (await np.locator('[data-testid="hydrated"]').textContent()) === 'server',
        'unexpected client marker',
      );
    });
    if (orchestration) {
      await check('No JS: workflow content is server-rendered', async () => {
        assert(await np.locator('[data-testid="wf-open-Revenue"]').isVisible(), 'no buttons');
        assert(await np.locator('[data-testid="palette-toggle"]').isVisible(), 'no toggle');
      });
    }
    await nojs.close();

    // --- Slow hydration + event replay ---------------------------------------------------------
    const slow = await serve(distDir, { delayMainMs: 1500 });
    const slowCtx = await browser.newContext();
    const sp = await slowCtx.newPage();
    // Module scripts run before DOMContentLoaded, so wait only for the response to commit.
    await sp.goto(slow.url, { waitUntil: 'commit' });
    await sp.waitForSelector('[data-testid="title"]', { state: 'visible' });
    await check('Slow hydration: SSR content is visible before the bundle arrives', async () => {
      assert(
        await sp.locator('[data-testid="title"]').isVisible(),
        'title not visible during slow load',
      );
      assert(
        (await sp.locator('[data-testid="hydrated"]').textContent()) === 'server',
        'hydrated too early',
      );
    });
    await check(
      'Slow hydration: a pre-hydration click is replayed once the app is ready',
      async () => {
        await sp.click('[data-testid="toggle"]', { noWaitAfter: true });
        await sp.waitForFunction(
          () => document.querySelector('[data-testid="hydrated"]')?.textContent === 'client',
          undefined,
          {
            timeout: 8000,
          },
        );
        await sp.waitForSelector('[data-testid="panel"]', { timeout: 4000 });
      },
    );
    await slowCtx.close();
    slow.server.close();

    // --- Measurements --------------------------------------------------------------------------
    const initial = [...new Set(html.match(/(?:main|chunk-\w+)\.js/g))].map((name) =>
      readFileSync(join(distDir, name)),
    );
    const kB = (sizes) => (sizes.reduce((sum, size) => sum + size, 0) / 1024).toFixed(1);
    rows.push({
      name: 'Measured: initial JavaScript of this fixture (Angular, router and hydration included)',
      passed: true,
      detail: `${kB(initial.map((f) => f.length))} kB raw, ${kB(initial.map((f) => gzipSync(f).length))} kB gzip`,
    });

    return { major, versions, chromium: browser.version(), checks: rows };
  } finally {
    server.close();
    await browser.close();
  }
}

/** Whether the installed package declares `name`: a published version may predate a feature. */
function declares(dir, name) {
  const types = join(dir, 'node_modules/angular-movement/types/angular-movement.d.ts');
  return existsSync(types) && readFileSync(types, 'utf8').includes(name);
}

/** The dependency specifier under test: a published version, a given artifact, or a fresh pack. */
let tarball = givenTarball;
let spec = registry;
let label = `angular-movement@${registry} (registry)`;
if (!registry) {
  if (!tarball) {
    info('Building and packing the library…');
    run('pnpm', ['exec', 'ng', 'build', 'movement'], ROOT);
    const packed = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', ROOT], DIST));
    tarball = join(ROOT, packed[0].filename);
    ok(`packed ${packed[0].filename}`);
  }
  spec = `file:${tarball}`;
  label = basename(tarball);
}
info(`Source under test: ${SOURCE} — ${label}`);

const evidence = [];
const failures = [];

for (const major of majors) {
  const dir = mkdtempSync(join(tmpdir(), `movement-runtime-${major}-`));
  info(`Angular ${major} → ${dir}`);
  cpSync(FIXTURE, dir, { recursive: true });
  const dep = (name) => [name, `^${major}.0.0`];
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: `movement-runtime-${major}`,
        version: '0.0.0',
        private: true,
        type: 'module',
        dependencies: Object.fromEntries([
          dep('@angular/common'),
          dep('@angular/compiler'),
          dep('@angular/core'),
          dep('@angular/platform-browser'),
          dep('@angular/platform-server'),
          dep('@angular/router'),
          dep('@angular/ssr'),
          ['angular-movement', spec],
          ['tslib', '^2.3.0'],
          ['rxjs', '^7.8.0'],
        ]),
        devDependencies: {
          '@angular/build': `^${major}.0.0`,
          '@angular/cli': `^${major}.0.0`,
          '@angular/compiler-cli': `^${major}.0.0`,
          typescript: TYPESCRIPT_FOR_ANGULAR[major] ?? 'latest',
        },
      },
      null,
      2,
    ),
  );

  try {
    cpSync(join(ROOT, 'src/docs-snippets/orchestration.ts'), join(dir, 'src/orchestration.ts'));
    info('  installing (npm; strict peers, explicit peer check if npm itself crashes)…');
    installWithPeerCheck(dir, 'angular-movement', (m) => info(`  ${m}`));
    if (registry) ok(`  installed from the registry (${assertRegistryInstall(dir, registry)})`);
    const orchestration = declares(dir, 'injectMotionScope');
    if (!orchestration) {
      writeFileSync(
        join(dir, 'src/orchestration-app.ts'),
        "import { Type } from '@angular/core';\nexport const ORCHESTRATION: Type<unknown>[] = [];\n",
      );
      rmSync(join(dir, 'src/orchestration.ts'));
      info('  no injectMotionScope in this package: orchestration checks are not run');
    }
    const hydratedEntrances = declares(dir, 'hydratedEntrances');
    if (!hydratedEntrances) {
      writeFileSync(join(dir, 'src/hydrated.ts'), 'export const HYDRATED_ROUTES = [];\n');
      info('  no hydratedEntrances in this package: its checks are not run');
    }
    info('  building + prerendering (AOT, production)…');
    run('npx', ['ng', 'build'], dir);
    info('  building the development variant (Angular only reports hydration problems there)…');
    const devBuild = ['--optimization=false', '--output-path=dist-dev'];
    run('npx', ['ng', 'build', ...devBuild], dir);

    const tree = JSON.parse(
      run('npm', ['ls', '--json', '--depth=0', '--all'], dir).toString() || '{}',
    );
    const versions = Object.fromEntries(
      [
        '@angular/core',
        '@angular/ssr',
        '@angular/platform-server',
        '@angular/router',
        'typescript',
      ].map((n) => [n, tree.dependencies?.[n]?.version ?? 'unknown']),
    );
    versions['angular-movement'] = label;
    versions['source'] = SOURCE;

    info('  running in Chromium…');
    const result = await runBrowserChecks({
      distDir: join(dir, 'dist/browser'),
      devDir: join(dir, 'dist-dev/browser'),
      major,
      versions,
      features: { orchestration, hydratedEntrances },
    });
    evidence.push(result);
    const failed = result.checks.filter((r) => !r.passed);
    if (failed.length) failures.push(major);
    else ok(`Angular ${major}: runtime validation passed (${result.checks.length} checks)`);
  } catch (error) {
    bad(`  Angular ${major} FAILED to build or run`);
    console.log(
      `${c.dim}${`${error.stdout ?? ''}${error.stderr ?? ''}${error.message}`.slice(-4000)}${c.reset}`,
    );
    failures.push(major);
  } finally {
    if (!keep) rmSync(dir, { recursive: true, force: true });
  }
}

if (!keep && !givenTarball && tarball) rmSync(tarball, { force: true });
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(evidence, null, 2));

console.log('\nResolved versions per major:');
for (const e of evidence)
  console.log(`  Angular ${e.major}: ${JSON.stringify(e.versions)}  (Chromium ${e.chromium})`);

if (failures.length) {
  bad(`runtime validation failed for Angular ${[...new Set(failures)].join(', ')}`);
  process.exit(1);
}
ok(`runtime validation passed for Angular ${majors.join(', ')}`);
