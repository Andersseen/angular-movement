import { Injectable } from '@angular/core';
import { normalizeSearchResultUrl } from '@doqs/analog/config';
import { doqPaths } from '../../../doq.paths';

export interface SearchResult {
  readonly url: string;
  readonly title: string;
  readonly section?: string;
  readonly excerpt: string;
}

interface PagefindPage {
  readonly url: string;
  readonly excerpt: string;
  readonly meta?: { readonly title?: string };
  readonly sub_results?: readonly {
    readonly title: string;
    readonly url: string;
    readonly excerpt: string;
    readonly anchor?: { readonly id: string };
  }[];
}

interface Pagefind {
  search(query: string): Promise<{ results: readonly { data(): Promise<PagefindPage> }[] }>;
}

const MAX_PAGES = 8;

/** Pagefind marks the match with `<mark>` and escapes the rest; the list shows plain text. */
const plain = (excerpt: string) =>
  new DOMParser().parseFromString(excerpt, 'text/html').body.textContent ?? '';

/** Reads the search index the build writes to `/pagefind/`. Nothing is downloaded before the first search. */
@Injectable({ providedIn: 'root' })
export class SiteSearchService {
  #pagefind: Promise<Pagefind> | undefined;

  async search(query: string): Promise<readonly SearchResult[]> {
    const pagefind = await this.#load();
    const { results } = await pagefind.search(query);
    const pages = await Promise.all(results.slice(0, MAX_PAGES).map((result) => result.data()));
    return pages.flatMap((page) => this.#toResult(page) ?? []);
  }

  #toResult(page: PagefindPage): SearchResult | undefined {
    const title = page.meta?.title?.trim() ?? page.url;
    // The best match inside the page, unless it is the title itself.
    const part = page.sub_results?.find((sub) => sub.anchor?.id && sub.title.trim() !== title);
    const url = normalizeSearchResultUrl(part?.url ?? page.url, doqPaths.basePath);
    if (!url) return undefined;
    return {
      url,
      title,
      ...(part && { section: part.title.trim() }),
      excerpt: plain(part?.excerpt ?? page.excerpt),
    };
  }

  #load(): Promise<Pagefind> {
    const path = '/pagefind/pagefind.js';
    this.#pagefind ??= import(/* @vite-ignore */ path).catch((error: unknown) => {
      this.#pagefind = undefined; // The next search tries again.
      throw error;
    });
    return this.#pagefind as Promise<Pagefind>;
  }
}
