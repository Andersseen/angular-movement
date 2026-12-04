import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { assertRegistryInstall, parseConsumerArgs } from './consumer-args.mjs';

const parse = (...argv) => parseConsumerArgs(argv, ['21', '22']);

describe('consumer validator arguments', () => {
  it('selects exactly the requested major, with or without --json', () => {
    assert.deepEqual(parse('21').majors, ['21']);
    assert.deepEqual(parse('22').majors, ['22']);
    assert.deepEqual(parse('21', '--json', 'o.json').majors, ['21']);
    assert.deepEqual(parse('--json', 'o.json', '22').majors, ['22']);
  });

  it('runs every supported major when none is given', () => {
    assert.deepEqual(parse().majors, ['21', '22']);
    assert.deepEqual(parse('--json', 'o.json').majors, ['21', '22']);
  });

  it('handles --keep independently of order', () => {
    assert.equal(parse('--keep').keep, true);
    assert.deepEqual(parse('--keep', '21'), { ...parse('21', '--keep') });
    assert.equal(parse('21').keep, false);
  });

  it('rejects an invalid major, unknown options and a missing value', () => {
    assert.throws(() => parse('20'), /Unsupported Angular major/);
    assert.throws(() => parse('21', '22'), /at most one/);
    assert.throws(() => parse('--josn', 'o.json'), /Unknown option/);
    assert.throws(() => parse('--json'), /argument missing|needs a value/i);
    assert.throws(() => parse('--json', '--keep'), /ambiguous|needs a value/i);
  });

  it('accepts one package source, and only an exact registry version', () => {
    assert.equal(parse('--registry', '1.7.0').registry, '1.7.0');
    assert.throws(() => parse('--registry', 'latest'), /exact version/);
    assert.throws(() => parse('--registry', '1.7.0', '--tarball', 'a.tgz'), /mutually exclusive/);
  });

  it('refuses a local file masquerading as a registry install', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lock-'));
    const write = (entry) =>
      writeFileSync(
        join(dir, 'package-lock.json'),
        JSON.stringify({ packages: { 'node_modules/angular-movement': entry } }),
      );
    write({ version: '1.7.0', resolved: 'file:../a.tgz', integrity: 'sha512-x' });
    assert.throws(() => assertRegistryInstall(dir, '1.7.0'), /not installed from the registry/);
    write({
      version: '1.7.0',
      resolved: 'https://registry.npmjs.org/angular-movement/-/angular-movement-1.7.0.tgz',
      integrity: 'sha512-x',
    });
    assert.equal(assertRegistryInstall(dir, '1.7.0'), 'sha512-x');
    assert.throws(() => assertRegistryInstall(dir, '1.8.0'), /expected 1.8.0/);
  });
});
