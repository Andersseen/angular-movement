#!/usr/bin/env node
/**
 * Real-app validation (ROADMAP 0.7).
 *
 * Builds and packs the library, then installs the **tarball** into a throwaway Angular app outside
 * this workspace and compiles it ahead of time with `strictTemplates`, once per supported Angular
 * major.
 *
 * Why this exists: the demo site imports the library through a Vite source alias, so it never
 * exercises the published package. Anything that only breaks after packaging is invisible until a
 * user hits it. On its first run this caught the library being uninstallable on Angular 22 — the
 * peer range still said `^21.2.0` only.
 *
 * Covers: peer resolution under a plain `npm install`, the `exports` map, the shipped `.d.ts`, and
 * AOT template type-checking of every directive and signal helper, of the bare attributes
 * (`strict-templates.ts`) and of the code blocks in both READMEs.
 * Does not cover: executing the package. Prerender, hydration and real browser behaviour of the
 * packed tarball are covered by `validate-consumer-runtime.mjs` (`pnpm validate:consumer:runtime`).
 *
 *   node scripts/validate-consumer.mjs            # every supported Angular major
 *   node scripts/validate-consumer.mjs 22         # one major
 *   node scripts/validate-consumer.mjs 22 --keep  # leave the temp app for inspection
 *   node scripts/validate-consumer.mjs --tarball a.tgz    # compile against that exact artifact
 *   node scripts/validate-consumer.mjs --registry 1.7.0   # compile against the published package
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRegistryInstall, parseConsumerArgs, supportedMajors } from './lib/consumer-args.mjs';
import { installWithPeerCheck } from './lib/install-with-peer-check.mjs';
import { readmeIndex, readmeModules } from './lib/readme-examples.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'validation/consumer');
const DIST = join(ROOT, 'dist/movement');

const {
  majors,
  keep,
  tarball: givenTarball,
  registry,
} = parseConsumerArgs(process.argv.slice(2), supportedMajors(ROOT), { json: false });

/**
 * Each Angular major pins a narrow TypeScript peer range, so the consumer app has to match it.
 * Unknown majors fall back to whatever the toolchain resolves.
 */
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

function run(cmd, cmdArgs, cwd) {
  return execFileSync(cmd, cmdArgs, { cwd, encoding: 'utf8', stdio: 'pipe' });
}

let tarball = givenTarball;
if (!registry && !tarball) {
  info('Building and packing the library…');
  run('pnpm', ['exec', 'ng', 'build', 'movement'], ROOT);
  const packOutput = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', ROOT], DIST));
  tarball = join(ROOT, packOutput[0].filename);
  ok(`packed ${packOutput[0].filename}`);
}
const spec = registry ?? `file:${tarball}`;
info(`Source under test: ${registry ? 'REGISTRY' : 'PACKED'} — ${spec}`);

/** The README blocks, compiled from the Markdown itself. An older published package may lack an API. */
const readmeFiles = {};
if (registry) info('README examples describe this checkout, so they are not compiled here');
else {
  for (const [prefix, file] of [
    ['root', 'README.md'],
    ['package', 'projects/movement/README.md'],
  ]) {
    const { files, complete, templates } = readmeModules(
      readFileSync(join(ROOT, file), 'utf8'),
      prefix,
    );
    Object.assign(readmeFiles, files);
    info(`${file}: ${complete} complete example(s) and ${templates} template(s) to compile`);
  }
}

const failures = [];

for (const major of majors) {
  const dir = mkdtempSync(join(tmpdir(), `movement-consumer-${major}-`));
  info(`Angular ${major} → ${dir}`);

  cpSync(FIXTURE, dir, { recursive: true });
  // The workflows the docs and the Motion Lab show, compiled against the packed types too.
  cpSync(join(ROOT, 'src/docs-snippets/orchestration.ts'), join(dir, 'src/orchestration.ts'));
  mkdirSync(join(dir, 'src/readme'));
  for (const [name, source] of Object.entries(readmeFiles))
    writeFileSync(join(dir, 'src/readme', name), source);
  writeFileSync(join(dir, 'src/readme/index.ts'), readmeIndex(Object.keys(readmeFiles)));

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify(
      {
        name: `movement-consumer-${major}`,
        version: '0.0.0',
        private: true,
        type: 'module',
        dependencies: {
          '@angular/common': `^${major}.0.0`,
          '@angular/compiler': `^${major}.0.0`,
          '@angular/core': `^${major}.0.0`,
          '@angular/platform-browser': `^${major}.0.0`,
          'angular-movement': spec,
          tslib: '^2.3.0',
          rxjs: '^7.8.0',
        },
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
    // A plain `npm install` (no workspace, no overrides) is what a user runs — and it is what
    // surfaces a peer-range conflict rather than silently resolving it.
    info(`  installing (npm, strict peers)…`);
    const install = installWithPeerCheck(dir, 'angular-movement', (m) => info(`  ${m}`));
    ok(`  install resolved with no peer conflict (${install.mode})`);
    if (registry) ok(`  installed from the registry (${assertRegistryInstall(dir, registry)})`);

    info('  building (AOT, strictTemplates)…');
    run('npx', ['ng', 'build'], dir);
    ok(`  Angular ${major}: AOT build passed`);
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();
    bad(`  Angular ${major} FAILED`);
    console.log(`${c.dim}${output.slice(-4000)}${c.reset}`);
    failures.push(major);
  } finally {
    if (!keep) rmSync(dir, { recursive: true, force: true });
  }
}

if (!keep && !givenTarball && tarball) rmSync(tarball, { force: true });

if (failures.length) {
  bad(`consumer validation failed for Angular ${failures.join(', ')}`);
  process.exit(1);
}
ok(`consumer validation passed for Angular ${majors.join(', ')}`);
