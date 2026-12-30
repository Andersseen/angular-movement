import type { Page } from '@playwright/test';

export const ORIGIN = 'https://angular-movement.andersseen.dev';

/** Every page the site publishes. */
export async function sitemapRoutes(page: Page): Promise<string[]> {
  const xml = await (await page.request.get('/sitemap.xml')).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, '') || '/');
}
