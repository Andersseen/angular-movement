import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fencedBlocks, readmeIndex, readmeModules } from './readme-examples.mjs';

const doc = [
  '# x',
  '```ts',
  "import { a } from 'b';",
  'a();',
  '```',
  '```ts',
  'readonly fragment = 1;',
  '```',
  '```html',
  '<p>`${1}`</p>',
  '```',
].join('\n');

test('reads fenced blocks with their language and line', () => {
  assert.deepEqual(
    fencedBlocks(doc).map(({ lang, line }) => [lang, line]),
    [
      ['ts', 2],
      ['ts', 6],
      ['html', 9],
    ],
  );
});

test('compiles complete blocks untouched, wraps templates and skips fragments', () => {
  const { files, complete, templates } = readmeModules(doc, 'x');
  assert.deepEqual([complete, templates], [1, 1]);
  assert.ok(files['x-l2.ts'].startsWith("import { a } from 'b';\na();"));
  assert.ok(files['x-templates.ts'].includes('<p>\\`\\${1}\\`</p>'));
  assert.ok(!JSON.stringify(files).includes('fragment'));
  assert.ok(readmeIndex(Object.keys(files)).includes("from './x-templates'"));
});

test('both READMEs still offer complete examples and templates', () => {
  for (const file of ['README.md', 'projects/movement/README.md']) {
    const { complete, templates } = readmeModules(readFileSync(file, 'utf8'), 'x');
    assert.ok(complete >= 3 && templates >= 8, `${file}: ${complete} / ${templates}`);
  }
});
