/** Command line and package-source selection shared by the two consumer validators. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

/**
 * `[major] [--keep] [--json <file>] [--tarball <file> | --registry <version>]`, in any order.
 * Throws on anything else, so a typo can never silently run a different matrix.
 */
export function parseConsumerArgs(argv, supported, { json = true } = {}) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      keep: { type: 'boolean', default: false },
      tarball: { type: 'string' },
      registry: { type: 'string' },
      ...(json ? { json: { type: 'string' } } : {}),
    },
  });
  for (const name of ['json', 'tarball', 'registry']) {
    const value = values[name];
    if (value !== undefined && (value === '' || value.startsWith('-'))) {
      throw new Error(`--${name} needs a value.`);
    }
  }
  if (positionals.length > 1) throw new Error(`Expected at most one major: ${positionals}.`);
  const [major] = positionals;
  if (major !== undefined && !supported.includes(major)) {
    throw new Error(`Unsupported Angular major "${major}". Supported: ${supported.join(', ')}.`);
  }
  if (values.tarball && values.registry) {
    throw new Error('--tarball and --registry are mutually exclusive.');
  }
  if (values.registry && !/^\d+\.\d+\.\d+$/.test(values.registry)) {
    throw new Error(`--registry needs an exact version, got "${values.registry}".`);
  }
  return {
    majors: major ? [major] : [...supported],
    keep: values.keep,
    jsonOut: values.json,
    tarball: values.tarball ? resolve(values.tarball) : undefined,
    registry: values.registry,
  };
}

/** Majors the library claims to support, derived from its own peer range. */
export function supportedMajors(root) {
  const peer = JSON.parse(readFileSync(resolve(root, 'projects/movement/package.json'), 'utf8'))
    .peerDependencies['@angular/core'];
  return [...peer.matchAll(/\^(\d+)\./g)].map((m) => m[1]);
}

/**
 * Proves a `--registry` run really installed the published bytes: the lockfile must resolve the
 * package from the npm registry, never from a local file.
 */
export function assertRegistryInstall(dir, version) {
  const lock = JSON.parse(readFileSync(resolve(dir, 'package-lock.json'), 'utf8'));
  const entry = lock.packages?.['node_modules/angular-movement'];
  if (entry?.version !== version) {
    throw new Error(`installed angular-movement ${entry?.version}, expected ${version}`);
  }
  if (!entry.resolved?.startsWith('https://registry.npmjs.org/') || !entry.integrity) {
    throw new Error(`angular-movement was not installed from the registry: ${entry.resolved}`);
  }
  return entry.integrity;
}
