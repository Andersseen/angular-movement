#!/usr/bin/env node
/**
 * Before the search index is built: marks the generated API pages as less important than the guides.
 *
 * Someone who searches "modal" or "list" wants the page that explains how to build one, not the type
 * that has the word in its description. A search for an API name still finds its page first, because no
 * guide has that name as its title. Doqs has no option for this (docs/integrations/doqs-feedback.md).
 *
 *   node scripts/weigh-search.mjs [publicDir]
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const WEIGHT = '0.3';
const ARTICLE = /(<article\b[^>]*\bdata-pagefind-body(?:="")?)(?![^>]*data-pagefind-weight)/;

export const weigh = (html) => html.replace(ARTICLE, `$1 data-pagefind-weight="${WEIGHT}"`);

export function weighReference(publicDir) {
  const reference = join(publicDir, 'docs/reference');
  const pages = readdirSync(reference, { recursive: true }).filter((file) =>
    file.endsWith('.html'),
  );
  let marked = 0;
  for (const page of pages) {
    const path = join(reference, page);
    const html = readFileSync(path, 'utf8');
    const weighed = weigh(html);
    if (!weighed.includes(`data-pagefind-weight="${WEIGHT}"`)) {
      throw new Error(`weigh-search: ${path} has no element with data-pagefind-body`);
    }
    if (weighed !== html) writeFileSync(path, weighed);
    marked += 1;
  }
  return marked;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const marked = weighReference(resolve(process.argv[2] ?? 'dist/analog/public'));
  console.log(`weigh-search: ${marked} reference pages rank below the guides`);
}
