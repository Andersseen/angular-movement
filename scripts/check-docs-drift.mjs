#!/usr/bin/env node
/**
 * Fails when the documented directive reference no longer matches the library source.
 *
 * The reference in `src/app/shared/api/directive-reference.ts` is hand-written prose + types that
 * cannot be fully derived from the source, but every *fact* in it can be checked: which directives
 * exist, their selectors, their input names, and which inputs are required.
 *
 * Reuses `.claude/scripts/api-surface.mjs --json` as the parser so there is exactly one place that
 * knows how to read the library.
 *
 *   node scripts/check-docs-drift.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const REFERENCE = 'src/app/shared/api/directive-reference.ts';

/** Inputs every directive inherits from the shared timing config — documented selectively. */
const OPTIONAL_TO_DOCUMENT = new Set([
  'moveDuration',
  'moveEasing',
  'moveDelay',
  'moveDisabled',
  'moveSpring',
  'moveReverseDuration',
  'moveReverseEasing',
  'moveTransition',
]);

const surface = JSON.parse(
  execFileSync('node', ['.claude/scripts/api-surface.mjs', '--json'], { encoding: 'utf8' }),
);

const referenceSource = readFileSync(REFERENCE, 'utf8');

/** Pulls each documented directive block out of the reference module. */
function parseReference(source) {
  const entries = [];
  const blockRe = /\{\s*name:\s*'(\w+)',\s*selector:\s*'([^']+)',([\s\S]*?)\n {2}\},?\n/g;
  let match;
  while ((match = blockRe.exec(source))) {
    const [, name, selector, body] = match;
    const inputs = [...body.matchAll(/\{\s*name:\s*'(\w+)',[\s\S]*?required:\s*(true|false)/g)].map(
      (m) => ({ name: m[1], required: m[2] === 'true' }),
    );
    entries.push({ name, selector, inputs });
  }
  return entries;
}

/**
 * Selectors are compared semantically, not textually:
 * - whitespace between alternatives is insignificant (`[a], [b]` ≡ `[a],[b]`);
 * - docs may use the structural-directive form (`*movePresence` ≡ `[movePresence]`), which is how
 *   users actually write it in a template.
 */
function selectorsMatch(documented, source) {
  const normalize = (selector) =>
    selector
      .split(',')
      .map((part) => part.trim().replace(/^\*(\w+)$/, '[$1]'))
      .filter(Boolean)
      .sort()
      .join(',');

  return normalize(documented) === normalize(source);
}

const documented = parseReference(referenceSource);
const errors = [];

const byName = new Map(surface.map((d) => [d.className, d]));
const documentedNames = new Set(documented.map((d) => d.name));

for (const directive of surface) {
  if (!documentedNames.has(directive.className)) {
    errors.push(`${directive.className} exists in the library but is missing from ${REFERENCE}`);
  }
}

for (const entry of documented) {
  const actual = byName.get(entry.name);
  if (!actual) {
    errors.push(`${entry.name} is documented in ${REFERENCE} but no longer exists in the library`);
    continue;
  }

  if (!selectorsMatch(entry.selector, actual.selector)) {
    errors.push(
      `${entry.name}: documented selector ${entry.selector} != source selector ${actual.selector}`,
    );
  }

  const actualInputs = new Map(
    actual.inputs.map((raw) => [raw.replace(/\*$/, ''), raw.endsWith('*')]),
  );

  for (const input of entry.inputs) {
    if (!actualInputs.has(input.name)) {
      errors.push(`${entry.name}: documented input "${input.name}" does not exist in the source`);
      continue;
    }
    const requiredInSource = actualInputs.get(input.name);
    if (requiredInSource !== input.required) {
      errors.push(
        `${entry.name}: input "${input.name}" is ${requiredInSource ? 'required' : 'optional'} in ` +
          `the source but documented as ${input.required ? 'required' : 'optional'}`,
      );
    }
  }

  // Required inputs are the API contract — they must always be documented.
  for (const [inputName, isRequired] of actualInputs) {
    const isDocumented = entry.inputs.some((i) => i.name === inputName);
    if (!isDocumented && (isRequired || !OPTIONAL_TO_DOCUMENT.has(inputName))) {
      errors.push(
        `${entry.name}: input "${inputName}" exists in the source but is not documented` +
          (isRequired ? ' (and it is required)' : ''),
      );
    }
  }
}

/**
 * Editorial pages cannot be generated from the source, so they are checked for the failure modes
 * that actually bite:
 *   1. every `moveSomething` identifier they mention still exists (renamed inputs silently
 *      outliving the rename);
 *   2. known-wrong *patterns* in code samples (see ANTI_PATTERNS) do not reappear.
 */
function listFiles(dir, test, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) listFiles(full, test, out);
    else if (test(full)) out.push(full);
  }
  return out;
}

const EDITORIAL_PAGES = [
  // Markdown is the documentation's source of truth (Doqs); the generated copies and the generated
  // API reference are derived from these and from the library, so only the authored files are checked.
  ...listFiles('src/authoring/docs', (f) => f.endsWith('.md')),
  ...listFiles('src/app/pages/home', (f) => f.endsWith('.ts') && !f.endsWith('.spec.ts')),
  'README.md',
  'MIGRATION.md',
  'projects/movement/README.md',
].filter((f) => existsSync(f));

const knownIdentifiers = new Set();
for (const directive of surface) {
  for (const part of directive.selector.split(',')) {
    knownIdentifiers.add(part.trim().replace(/[[\]*]/g, ''));
  }
  if (directive.exportAs) knownIdentifiers.add(directive.exportAs);
  for (const input of directive.inputs) knownIdentifiers.add(input.replace(/\*$/, ''));
  for (const output of directive.outputs) knownIdentifiers.add(output);
  for (const signal of directive.signals) knownIdentifiers.add(signal);
}
// Everything the package exports (functions, constants, types) is a legitimate identifier too.
const apiReport = readFileSync('projects/movement/api-report.txt', 'utf8');
for (const match of apiReport.matchAll(/\bmove[A-Z]\w*/g)) knownIdentifiers.add(match[0]);
// Identifiers that are documented as concepts or inputs of a *template-level* config object.
const CONCEPT_IDENTIFIERS = new Set([
  'moveMigrate',
  'moveFadeIn' /* deliberate invented name in mcp.page.ts */,
]);
for (const id of CONCEPT_IDENTIFIERS) knownIdentifiers.add(id);

for (const page of EDITORIAL_PAGES) {
  const source = readFileSync(page, 'utf8');
  const mentioned = new Set(source.match(/\bmove[A-Z]\w*/g) ?? []);
  for (const identifier of mentioned) {
    if (!knownIdentifiers.has(identifier)) {
      errors.push(`${page}: mentions "${identifier}", which does not exist in the library`);
    }
  }
}

/**
 * Patterns that were once published and are semantically wrong. Each is matched per element-ish
 * chunk (a tag, or a JS object), so unrelated examples on the same page do not trigger it.
 */
const ANTI_PATTERNS = [
  {
    name: '[moveAnimate] on a host that also has [moveVariants] (moveAnimate is ignored there; use moveVariant)',
    test: (source) =>
      [...source.matchAll(/<[a-zA-Z][^<>]*?>/gs)].some(
        ([tag]) => /\[?moveVariants\]?\s*=/.test(tag) && /\[moveAnimate\]\s*=\s*"[^"]*\?/.test(tag),
      ),
  },
  {
    name: 'claims per-property easing falls back to the global easing (only transform channels share one)',
    test: (source) =>
      /per-property\s+(<code>|`)?easing(<\/code>|`)?\s+values\s+currently\s+fall\s+back/i.test(
        source,
      ),
  },
  {
    name: 'documents an npx/pnpm dlx command for the unpublished movement-migrate package',
    test: (source) => /(npx|pnpm dlx|yarn dlx)\s+(angular-)?movement-migrate/.test(source),
  },
];

for (const page of EDITORIAL_PAGES) {
  const source = readFileSync(page, 'utf8');
  for (const pattern of ANTI_PATTERNS) {
    if (pattern.test(source)) errors.push(`${page}: ${pattern.name}`);
  }
}

/**
 * Internal links in the authored Markdown must resolve: a guide that links `/docs/guides/enterr`
 * or a demo that was renamed fails here rather than 404ing for a reader. Doqs resolves `[[api:X]]`
 * itself (`doq content check`); this covers the plain `/docs/…` and `/demos/…` links.
 */
const docsRoot = 'src/content/docs';
const demoSlugs = new Set(
  listFiles('src/app/pages/demos', (f) => f.endsWith('.page.ts') && !f.endsWith('.spec.ts')).map(
    (f) => f.replace(/^.*\//, '').replace(/\.page\.ts$/, ''),
  ),
);
const docRoutes = new Set(['/docs']);
for (const file of listFiles(docsRoot, (f) => f.endsWith('.md'))) {
  const route = '/docs/' + file.slice(docsRoot.length + 1).replace(/\.md$/, '');
  docRoutes.add(route.replace(/\/index$/, ''));
}
for (const page of EDITORIAL_PAGES.filter((f) => f.endsWith('.md') && f.startsWith('src/'))) {
  const source = readFileSync(page, 'utf8');
  for (const [, target] of source.matchAll(/\]\((\/(?:docs|demos)[^)\s#]*)(?:#[^)\s]*)?\)/g)) {
    const path = target.replace(/\/$/, '');
    const ok = path.startsWith('/demos')
      ? path === '/demos' || demoSlugs.has(path.slice('/demos/'.length))
      : docRoutes.has(path);
    if (!ok) errors.push(`${page}: links to ${target}, which is not a documentation page or demo`);
  }
}

/**
 * Claims that name a number or a dependency (audit AM10, AM11). The Motion Lab prints its count from
 * the catalog; the READMEs are Markdown, so theirs are compared with it here.
 */
const catalog = readFileSync('src/app/shared/components/demo-workbench/demo-navigation.ts', 'utf8');
const catalogPaths = [...catalog.matchAll(/\bpath: '([^']+)'/g)].map((match) => match[1]);
for (const slug of demoSlugs)
  if (slug !== 'index' && !catalogPaths.includes(slug))
    errors.push(`/demos/${slug} is a demo page missing from the Motion Lab catalog`);
for (const slug of catalogPaths)
  if (!demoSlugs.has(slug)) errors.push(`the Motion Lab catalog lists ${slug}, which has no page`);

const DEMO_CLAIM = /\b(\d+)\s+(?:live\s+|interactive\s+)?(?:demos|playgrounds|experiments)\b/gi;
for (const page of [...EDITORIAL_PAGES, 'src/app/pages/demos.page.ts']) {
  for (const [claim, count] of readFileSync(page, 'utf8').matchAll(DEMO_CLAIM))
    if (Number(count) !== catalogPaths.length)
      errors.push(`${page}: says "${claim}", the Motion Lab has ${catalogPaths.length}`);
}

const libraryPackage = JSON.parse(readFileSync('projects/movement/package.json', 'utf8'));
const dependencies = Object.keys(libraryPackage.dependencies ?? {});
if (dependencies.join() !== 'tslib')
  errors.push(
    `the library depends on ${dependencies.join(', ') || 'nothing'}, but the home page says tslib is the only one`,
  );
for (const page of [...EDITORIAL_PAGES, 'projects/movement/package.json'])
  if (
    /\b(?:zero|no|0)[\s-]+(?:runtime[\s-]+)?(?:deps|dependencies)\b/i.test(
      readFileSync(page, 'utf8'),
    )
  )
    errors.push(`${page}: claims to have no dependencies, but the library depends on tslib`);

/** The size we advertise is the one `measure-bundle.mjs` enforces, so raising the budget updates the text. */
const budget = readFileSync('scripts/measure-bundle.mjs', 'utf8').match(
  /'one directive \(moveEnter\)': ([\d_]+)/,
);
if (!budget) errors.push('scripts/measure-bundle.mjs: the "one directive" budget was not found');
else
  for (const page of ['README.md', 'src/app/pages/home/sections/features/features.ts']) {
    const claimed = readFileSync(page, 'utf8').match(/CI fails above ([\d.]+) kB/)?.[1];
    if (Number(claimed) !== Number(budget[1].replace(/_/g, '')) / 1000)
      errors.push(`${page}: says CI fails above ${claimed} kB, the budget is ${budget[1]} bytes`);
  }

for (const page of ['SECURITY.md', 'SUPPORT.md']) {
  const pinned = readFileSync(page, 'utf8').match(/\bv?\d+\.\d+(?:\.(?:\d+|x))?\b/);
  if (pinned)
    errors.push(
      `${page}: names version ${pinned[0]}; the policy is "latest minor" so it cannot go stale`,
    );
}

if (errors.length) {
  console.error(`✗ docs drift — ${errors.length} problem(s) against the library source:\n`);
  for (const error of errors) console.error(`  • ${error}`);
  console.error('\nUpdate the docs so they match the library source.');
  process.exit(1);
}

console.log(
  `✓ no docs drift — ${documented.length} documented directives match the library source ` +
    `(${surface.length} in the API surface); ${EDITORIAL_PAGES.length} editorial files mention ` +
    `only existing identifiers and contain no known-wrong patterns`,
);
