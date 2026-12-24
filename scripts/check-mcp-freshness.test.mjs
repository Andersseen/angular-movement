import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareSnapshots, describe } from './check-mcp-freshness.mjs';

const directive = (inputs) => ({
  className: 'MoveTapDirective',
  selector: '[moveWhileTap]',
  description: 'any text',
  inputs: inputs.map((name) => ({ name, type: 'string' })),
});
const snapshot = (inputs, presets) => ({ directives: [directive(inputs)], presets });

test('reports what the published snapshot lacks and what it still lists', () => {
  const difference = compareSnapshots(
    snapshot(['moveWhileTap', 'moveSpring'], ['fade-up', 'press']),
    snapshot(['moveWhileTap', 'moveOld'], ['fade-up']),
  );
  assert.deepEqual(difference, {
    missing: ['preset press', 'MoveTapDirective.moveSpring: string'],
    obsolete: ['MoveTapDirective.moveOld: string'],
  });
  const message = describe({ sourceVersion: '0.2.0', publishedVersion: '0.1.0', ...difference });
  assert.match(message, /lacks preset press, .* still lists .*moveOld.* publish 0\.2\.0/);
});

test('asks for a version bump when the behind version is already published', () => {
  const message = describe({
    sourceVersion: '0.2.0',
    publishedVersion: '0.2.0',
    missing: ['preset press'],
    obsolete: [],
  });
  assert.match(message, /bump projects\/movement-mcp\/package\.json/);
});

test('mentions an unpublished version even when the API is the same', () => {
  const same = compareSnapshots(snapshot(['a'], ['b']), snapshot(['a'], ['b']));
  assert.match(
    describe({ sourceVersion: '0.2.1', publishedVersion: '0.2.0', ...same }),
    /0\.2\.1 is ready/,
  );
  assert.equal(describe({ sourceVersion: '0.2.0', publishedVersion: '0.2.0', ...same }), null);
});
