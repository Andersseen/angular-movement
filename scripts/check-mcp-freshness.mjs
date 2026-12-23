#!/usr/bin/env node
/**
 * Warns when the published `angular-movement-mcp` describes an older API than this repository.
 *
 * The MCP package has its own version and is published by hand, so nothing else notices when npm keeps
 * serving agents a snapshot without the newest inputs or presets. It never fails a build: being behind
 * is a release to schedule, and an unreachable registry says nothing about the code.
 *
 *   node scripts/check-mcp-freshness.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const PACKAGE = 'angular-movement-mcp';

/** What an agent would look up: selectors, inputs and presets. Descriptions may differ freely. */
function surface(snapshot) {
  const names = new Set(snapshot.presets.map((preset) => `preset ${preset}`));
  for (const { className, selector, inputs } of snapshot.directives) {
    names.add(`${className} (${selector})`);
    for (const { name, type } of inputs) names.add(`${className}.${name}: ${type}`);
  }
  return names;
}

export function compareSnapshots(source, published) {
  const [wanted, served] = [surface(source), surface(published)];
  return {
    missing: [...wanted].filter((name) => !served.has(name)),
    obsolete: [...served].filter((name) => !wanted.has(name)),
  };
}

export function describe({ sourceVersion, publishedVersion, missing, obsolete }) {
  const reasons = [];
  if (missing.length) reasons.push(`it lacks ${list(missing)}`);
  if (obsolete.length) reasons.push(`it still lists ${list(obsolete)}`);
  if (!reasons.length && sourceVersion !== publishedVersion)
    reasons.push(`version ${sourceVersion} is ready in the repository`);
  if (!reasons.length) return null;
  const bump =
    sourceVersion === publishedVersion
      ? 'bump projects/movement-mcp/package.json, then publish'
      : `publish ${sourceVersion}`;
  return `npm serves ${PACKAGE}@${publishedVersion}, but ${reasons.join(' and ')}. To fix it, ${bump} (docs/RELEASING.md, "The MCP package").`;
}

function list(names) {
  const shown = names.slice(0, 5).join(', ');
  return names.length > 5 ? `${shown} and ${names.length - 5} more` : shown;
}

function readPublished() {
  const dir = mkdtempSync(join(tmpdir(), 'movement-mcp-'));
  try {
    const [{ filename, version }] = JSON.parse(
      execFileSync('npm', ['pack', `${PACKAGE}@latest`, '--json', '--pack-destination', dir], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    const snapshot = execFileSync(
      'tar',
      ['-xOzf', join(dir, filename), 'package/dist/data/api-snapshot.json'],
      { encoding: 'utf8', maxBuffer: 1 << 26 },
    );
    return { version, snapshot: JSON.parse(snapshot) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const json = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
  const annotate = (message) =>
    console.log(
      process.env['GITHUB_ACTIONS'] ? `::warning title=MCP package::${message}` : `! ${message}`,
    );
  try {
    const published = readPublished();
    const message = describe({
      sourceVersion: json('projects/movement-mcp/package.json').version,
      publishedVersion: published.version,
      ...compareSnapshots(
        json('projects/movement-mcp/src/data/api-snapshot.json'),
        published.snapshot,
      ),
    });
    if (message) annotate(message);
    else console.log(`✓ ${PACKAGE}@${published.version} on npm matches the library source`);
  } catch (error) {
    annotate(`Could not compare ${PACKAGE} with npm: ${String(error.message).split('\n')[0]}`);
  }
}
