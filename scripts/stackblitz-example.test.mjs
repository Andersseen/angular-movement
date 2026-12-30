import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path) => readFileSync(resolve(import.meta.dirname, '..', path), 'utf8');
const numbers = (version) => version.split('.').map(Number);

test('the StackBlitz example installs a version npm already serves', () => {
  const range = JSON.parse(read('examples/stackblitz/package.json')).dependencies[
    'angular-movement'
  ];
  assert.match(range, /^\^\d+\.\d+\.\d+$/);
  const wanted = numbers(range.slice(1));
  const released = numbers(JSON.parse(read('.release-please-manifest.json'))['projects/movement']);
  const difference = wanted.map((part, i) => part - released[i]).find((part) => part !== 0) ?? 0;
  assert.ok(difference <= 0, `${range} is newer than the last release, ${released.join('.')}`);
});

test('the site and the docs open the example that exists', () => {
  for (const file of ['src/app/shared/site.ts', 'src/authoring/docs/get-started.md']) {
    const link = /stackblitz\.com\/github\/[^/]+\/[^/]+\/tree\/main\/([^?)']+)\?file=([^)']+)/.exec(
      read(file),
    );
    assert.ok(link, `${file} links the example`);
    assert.ok(existsSync(resolve(link[1], decodeURIComponent(link[2]))), `${link[1]} exists`);
  }
});
