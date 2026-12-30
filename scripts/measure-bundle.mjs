#!/usr/bin/env node
/**
 * What `angular-movement` adds to an application's JavaScript.
 *
 * Builds the same small Angular app several times for production, each time importing a little more
 * of the **packed** library, and compares it with the app that does not use it. The difference is
 * what a user downloads for a feature: tree shaking, minification and Angular's own optimisations are
 * the application's, not an approximation of them. The size npm reports is a different thing.
 *
 * Budgets are on the compressed difference, with about 10 % of room. Raising one is a decision to
 * make in review, not a way to get CI green.
 *
 *   node scripts/measure-bundle.mjs [--tarball a.tgz] [--json out.json] [--assert] [--keep]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const ROOT = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const VARIANTS = {
  baseline: { template: '<h1>Hello</h1><button>Save</button>' },
  'one directive (moveEnter)': {
    use: ['MoveEnterDirective'],
    template: '<h1 moveEnter="fade-up">Hello</h1><button>Save</button>',
  },
  'hover + tap': {
    use: ['MoveHoverDirective', 'MoveTapDirective'],
    template: '<h1>Hello</h1><button moveWhileHover moveWhileTap>Save</button>',
  },
  'motion values': {
    helpers: ['moveValue', 'moveTransform'],
    fields: "v = moveValue(0); w = moveTransform(this.v, [0, 1], ['0px', '9px']);",
    template: '<h1 [style.width]="w()">Hello</h1><button (click)="v.set(1)">Save</button>',
  },
  'spring value': {
    helpers: ['moveValue', 'moveSpringValue'],
    fields: 'v = moveValue(0); s = moveSpringValue(this.v);',
    template: '<h1 [style.opacity]="s()">Hello</h1><button (click)="v.set(1)">Save</button>',
  },
  'combined app': {
    use: [
      'MoveEnterDirective',
      'MoveHoverDirective',
      'MoveInViewDirective',
      'MovePresenceDirective',
      'MoveStaggerDirective',
      'MoveTapDirective',
      'MoveTextDirective',
    ],
    helpers: ['moveValue', 'moveSpringValue'],
    fields: 'v = moveValue(0); s = moveSpringValue(this.v);',
    template: `<h1 moveText [style.opacity]="s()">Hello</h1>
      <button moveWhileHover moveWhileTap (click)="v.set(1)">Save</button>
      <ul moveStagger><li moveInView="fade-up">One</li></ul>
      <p *movePresence="v() > 0" moveEnter="fade-up">Panel</p>`,
  },
  'one directive, all imported': {
    helpers: ['MOVEMENT_DIRECTIVES'],
    use: ['MOVEMENT_DIRECTIVES'],
    template: '<h1 moveEnter="fade-up">Hello</h1><button>Save</button>',
  },
};
/** The most gzipped bytes each variant may add to the baseline. */
const BUDGETS = {
  'one directive (moveEnter)': 13_400,
  'hover + tap': 14_600,
  'motion values': 5_300,
  'spring value': 6_200,
  'combined app': 24_300,
  'one directive, all imported': 13_400,
};

const run = (cmd, cmdArgs, cwd) =>
  execFileSync(cmd, cmdArgs, { cwd, encoding: 'utf8', stdio: 'pipe', maxBuffer: 1 << 26 });

const source = ({ use = [], helpers = [], fields = '', template }) => {
  const names = [...new Set([...use, ...helpers])];
  return `import { Component, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
${names.length ? `import { ${names.join(', ')} } from 'angular-movement';` : ''}
@Component({ selector: 'app-root', imports: [${use.join(', ')}], template: \`${template}\` })
class App { ${fields} }
bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] });
`;
};

const dir = mkdtempSync(join(tmpdir(), 'movement-bundle-'));
let results;
try {
  let tarball = option('--tarball');
  if (!tarball) {
    const [packed] = JSON.parse(
      run('npm', ['pack', '--json', '--pack-destination', dir], join(ROOT, 'dist/movement')),
    );
    tarball = join(dir, packed.filename);
  }
  const { devDependencies, dependencies } = JSON.parse(
    readFileSync(join(ROOT, 'package.json'), 'utf8'),
  );
  const pinned = (name) => [name, { ...dependencies, ...devDependencies }[name]];
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/index.html'), '<!doctype html><app-root></app-root>');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'movement-bundle',
      private: true,
      type: 'module',
      dependencies: Object.fromEntries([
        ...['common', 'compiler', 'core', 'platform-browser'].map((n) => pinned(`@angular/${n}`)),
        ['angular-movement', `file:${resolve(tarball)}`],
        pinned('rxjs'),
        pinned('tslib'),
      ]),
      devDependencies: Object.fromEntries(
        ['@angular/build', '@angular/cli', '@angular/compiler-cli', 'typescript'].map(pinned),
      ),
    }),
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        skipLibCheck: true,
        experimentalDecorators: true,
        importHelpers: true,
        target: 'ES2022',
        module: 'preserve',
        moduleResolution: 'bundler',
      },
      include: ['src/*.ts'],
      angularCompilerOptions: { strictTemplates: true },
    }),
  );
  const names = Object.keys(VARIANTS);
  const projects = names.map((name, i) => {
    writeFileSync(join(dir, `src/v${i}.ts`), source(VARIANTS[name]));
    const build = {
      builder: '@angular/build:application',
      options: {
        browser: `src/v${i}.ts`,
        index: 'src/index.html',
        outputPath: `dist/v${i}`,
        tsConfig: 'tsconfig.json',
        optimization: true,
        outputHashing: 'none',
      },
    };
    return [`v${i}`, { projectType: 'application', root: '', architect: { build } }];
  });
  writeFileSync(
    join(dir, 'angular.json'),
    JSON.stringify({
      version: 1,
      cli: { analytics: false },
      projects: Object.fromEntries(projects),
    }),
  );
  run('npm', ['install', '--no-audit', '--no-fund'], dir);

  const installed = JSON.parse(
    readFileSync(join(dir, 'node_modules/angular-movement/package.json'), 'utf8'),
  );
  if (installed.sideEffects !== false) throw new Error('the package lost `"sideEffects": false`');

  results = names.map((name, i) => {
    run('npx', ['ng', 'build', `v${i}`], dir);
    const out = join(dir, `dist/v${i}/browser`);
    const files = readdirSync(out).filter((f) => f.endsWith('.js'));
    const sum = (size) => files.reduce((n, f) => n + size(readFileSync(join(out, f))), 0);
    return {
      name,
      minified: sum((b) => b.length),
      gzip: sum((b) => gzipSync(b, { level: 9 }).length),
      brotli: sum((b) => brotliCompressSync(b).length),
    };
  });
} catch (error) {
  console.error(`${error.stdout ?? ''}${error.stderr ?? ''}${error.message}`.slice(-3000));
  process.exitCode = 1;
} finally {
  if (args.includes('--keep')) console.log(dir);
  else rmSync(dir, { recursive: true, force: true });
}

if (results) {
  const [base] = results;
  const failures = [];
  const kB = (bytes) => (bytes / 1000).toFixed(2).padStart(8);
  console.log(
    `${'kB'.padEnd(28)}${['minified', 'gzip', 'brotli'].map((h) => h.padStart(9)).join('')}   budget (gzip)`,
  );
  for (const row of results) {
    row.added = Object.fromEntries(
      ['minified', 'gzip', 'brotli'].map((key) => [key, row[key] - base[key]]),
    );
    row.budget = BUDGETS[row.name] ?? null;
    const shown = row === base ? row : row.added;
    const label = row === base ? row.name : `+ ${row.name}`;
    console.log(
      `${label.padEnd(28)}${kB(shown.minified)} ${kB(shown.gzip)} ${kB(shown.brotli)}   ${row.budget ? kB(row.budget) : ''}`,
    );
    if (row.budget && row.added.gzip > row.budget)
      failures.push(
        `${row.name} adds ${row.added.gzip} B gzipped, over its ${row.budget} B budget`,
      );
  }
  // The home page says this number, so it has to stay true.
  const stated = JSON.parse(
    readFileSync(join(ROOT, 'src/app/shared/library-size.json'), 'utf8'),
  ).oneDirectiveGzipKb;
  const measured = results[1].added.gzip / 1000;
  if (Math.round(measured) !== stated)
    failures.push(
      `src/app/shared/library-size.json says ${stated} kB, but one directive adds ${measured.toFixed(2)} kB`,
    );
  if (option('--json')) writeFileSync(option('--json'), `${JSON.stringify(results, null, 2)}\n`);
  for (const failure of failures) console.error(`✗ ${failure}`);
  if (failures.length && args.includes('--assert')) process.exitCode = 1;
}
