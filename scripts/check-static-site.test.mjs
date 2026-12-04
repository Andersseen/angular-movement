import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ORIGIN, checkPage, sitemapRoutes } from './check-static-site.mjs';

const page = (route, title = 'T') => {
  const d = 'A description that is long enough.';
  const meta = (k, v) => `<meta name="${k}" content="${v}">`;
  return `<head><title>${title}</title><link rel="canonical" href="${ORIGIN}${route}">
    ${meta('description', d)}${meta('og:title', title)}${meta('twitter:title', title)}
    ${meta('og:description', d)}${meta('twitter:description', d)}${meta('og:url', ORIGIN + route)}
    ${meta('og:image', ORIGIN + '/og-image.png')}${meta('og:image:alt', 'a')}
    ${meta('twitter:card', 'summary')}</head><main><h1>x</h1></main>`;
};

describe('static site checks', () => {
  it('enumerates the sitemap in order', () => {
    const xml = `<loc>${ORIGIN}/</loc><loc>${ORIGIN}/docs</loc>`;
    assert.deepEqual(sitemapRoutes(xml), ['/', '/docs']);
  });
  it('accepts a complete page', () => {
    assert.deepEqual(checkPage('/docs', page('/docs'), new Map()), []);
  });
  it('names the route for every problem', () => {
    const titles = new Map([['T', '/other']]);
    const problems = checkPage('/docs', page('/wrong').replace('<h1>x</h1>', ''), titles);
    assert.ok(problems.every((p) => p.startsWith('/docs: ')));
    for (const wanted of ['0 h1', 'canonical', 'title duplicates', 'og:url']) {
      assert.ok(
        problems.some((p) => p.includes(wanted)),
        wanted,
      );
    }
  });
});
