#!/usr/bin/env node
/**
 * Content and metadata assertions for every page of the built site, read straight from disk: no
 * server, so they are fast and cannot time out. Routing (status codes, redirects, headers) is what
 * `e2e-static/` checks through wrangler.
 *
 *   node scripts/check-static-site.mjs [dist/analog/public]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ORIGIN = 'https://angular-movement.andersseen.dev';

export function sitemapRoutes(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, '') || '/');
}

/** The prerendered file Cloudflare Pages serves for a route. */
export function routeFile(dir, route) {
  if (route === '/') return join(dir, 'index.html');
  const flat = join(dir, `${route}.html`);
  return existsSync(flat) ? flat : join(dir, route, 'index.html');
}

/** @returns {string[]} every problem on one page; `titles` accumulates across pages. */
export function checkPage(route, html, titles) {
  const problems = [];
  const fail = (message) => problems.push(`${route}: ${message}`);
  const count = (pattern) => (html.match(pattern) ?? []).length;
  if (count(/<h1[\s>]/g) !== 1) fail(`${count(/<h1[\s>]/g)} h1`);
  if (count(/<main[\s>]/g) !== 1) fail(`${count(/<main[\s>]/g)} main`);
  if (!html.includes(`<link rel="canonical" href="${ORIGIN}${route}">`))
    fail('wrong or missing canonical');

  const head = html.slice(0, html.indexOf('</head>'));
  const one = (key) => {
    const values = [
      ...head.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'g')),
    ].map((match) => match[1]);
    if (values.length !== 1) fail(`${values.length} × ${key}`);
    return values[0];
  };
  const title = head.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  const description = one('description');
  if (!description || description.length < 20) fail('missing description');
  if (!title) fail('missing title');
  if (titles.has(title)) fail(`title duplicates ${titles.get(title)}`);
  titles.set(title, route);
  if (one('og:title') !== title) fail('og:title differs from <title>');
  if (one('twitter:title') !== title) fail('twitter:title differs');
  if (one('og:description') !== description) fail('og:description differs');
  if (one('twitter:description') !== description) fail('twitter:description differs');
  if (one('og:url') !== `${ORIGIN}${route}`) fail('og:url differs');
  if (one('og:image') !== `${ORIGIN}/og-image.png`) fail('og:image');
  one('og:image:alt');
  one('twitter:card');
  if ((head.match(/rel="canonical"/g) ?? []).length !== 1) fail('canonical is not unique');
  if (/<meta name="robots"/.test(head)) fail('indexable page has robots');
  return problems;
}

export function checkSite(dir) {
  const routes = sitemapRoutes(readFileSync(join(dir, 'sitemap.xml'), 'utf8'));
  const problems = routes.length > 100 ? [] : [`sitemap lists only ${routes.length} routes`];
  const titles = new Map();
  for (const route of routes) {
    const file = routeFile(dir, route);
    if (!existsSync(file)) problems.push(`${route}: no prerendered file`);
    else problems.push(...checkPage(route, readFileSync(file, 'utf8'), titles));
  }
  return { routes, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { routes, problems } = checkSite(resolve(process.argv[2] ?? 'dist/analog/public'));
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.log(`${routes.length} pages checked, ${problems.length} problem(s).`);
  process.exit(problems.length ? 1 : 0);
}
