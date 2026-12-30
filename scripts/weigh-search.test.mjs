import assert from 'node:assert/strict';
import test from 'node:test';
import { weigh } from './weigh-search.mjs';

test('the article of a reference page gets a lower search weight, once', () => {
  const html =
    '<main><article class="doq-article" data-pagefind-body=""><h1>MoveTime</h1></article>';
  const weighed = weigh(html);
  assert.match(
    weighed,
    /<article class="doq-article" data-pagefind-body="" data-pagefind-weight="0.3">/,
  );
  assert.equal(weigh(weighed), weighed);
});

test('a page without an indexed article is left as it is', () => {
  assert.equal(weigh('<article class="card">x</article>'), '<article class="card">x</article>');
});
