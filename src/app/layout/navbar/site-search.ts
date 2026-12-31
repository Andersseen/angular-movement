import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { VoltNativeButton } from '@voltui/components';
import { LmnMagnifyingGlassIcon } from 'lumen-icons/magnifying-glass';
import { type SearchResult, SiteSearchService } from './site-search.service';

const DEBOUNCE_MS = 120;

/**
 * Documentation search for the pages outside `/docs`. Doqs mounts its own there and does not export it
 * (docs/integrations/doqs-feedback.md), so this one reads the same index and uses the same styles.
 */
@Component({
  selector: 'app-site-search',
  imports: [LmnMagnifyingGlassIcon, VoltNativeButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'site-search',
    '(document:keydown)': 'onShortcut($event)',
    '(click)': 'closeOutside($event)',
    '(keydown)': 'onKeydown($event)',
  },
  template: `
    <button
      voltButton
      variant="ghost"
      size="sm"
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      (click)="open()"
    >
      <lmn-magnifying-glass [size]="20" ariaLabel="" />
      <span class="sr-only lg:not-sr-only">Search</span>
      <kbd aria-hidden="true">{{ shortcut() }}</kbd>
    </button>

    <dialog #dialog class="doq-search-dialog" aria-labelledby="site-search-title">
      <h2 id="site-search-title" class="doq-search-title">Search documentation</h2>
      <form class="doq-search-form" role="search" (submit)="openFirst($event)">
        <input
          #input
          class="doq-search-input"
          type="search"
          autocomplete="off"
          spellcheck="false"
          aria-label="Search the documentation"
          placeholder="Search the documentation"
          (input)="search(input.value)"
        />
        <button voltButton variant="outline" type="button" (click)="dialog.close()">Close</button>
      </form>
      <p class="doq-search-status" role="status">{{ status() }}</p>
      @if (results().length) {
        <ul class="doq-search-results" aria-label="Search results">
          @for (result of results(); track result.url) {
            <li>
              <a class="doq-search-result" [href]="result.url" (click)="follow($event, result)">
                <span class="doq-search-result-title"
                  >{{ result.title }}
                  @if (result.section) {
                    <span class="doq-search-result-section"> › {{ result.section }}</span>
                  }
                </span>
                <span class="doq-search-result-excerpt">{{ result.excerpt }}</span>
              </a>
            </li>
          }
        </ul>
      }
    </dialog>
  `,
})
export class SiteSearch {
  readonly #service = inject(SiteSearchService);
  readonly #router = inject(Router);
  readonly #document = inject(DOCUMENT);
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  protected readonly results = signal<readonly SearchResult[]>([]);
  protected readonly status = signal('Type to search the documentation.');
  protected readonly shortcut = signal('Ctrl K');
  #timer: ReturnType<typeof setTimeout> | undefined;
  #query = '';

  constructor() {
    afterNextRender(() => {
      if (/Mac|iPhone|iPad/.test(navigator.platform)) this.shortcut.set('⌘K');
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#timer));
  }

  protected open(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    dialog.showModal();
    this.input().nativeElement.focus();
    this.input().nativeElement.select();
  }

  protected search(value: string): void {
    clearTimeout(this.#timer);
    this.#query = value.trim();
    if (!this.#query) {
      this.results.set([]);
      this.status.set('Type to search the documentation.');
      return;
    }
    this.status.set('Searching…');
    this.#timer = setTimeout(() => void this.#run(this.#query), DEBOUNCE_MS);
  }

  async #run(query: string): Promise<void> {
    let results: readonly SearchResult[] = [];
    let status: string;
    try {
      results = await this.#service.search(query);
      status = results.length
        ? `${results.length} ${results.length === 1 ? 'result' : 'results'}`
        : `No results for “${query}”.`;
    } catch {
      status = 'Search is unavailable right now. The search index could not be loaded.';
    }
    // A slower answer to an older query must not replace a newer one.
    if (query !== this.#query) return;
    this.results.set(results);
    this.status.set(status);
  }

  protected openFirst(event: Event): void {
    event.preventDefault();
    const [first] = this.results();
    if (first) this.#go(first);
  }

  protected follow(event: MouseEvent, result: SearchResult): void {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    this.#go(result);
  }

  #go(result: SearchResult): void {
    this.dialog().nativeElement.close();
    void this.#router.navigateByUrl(result.url);
  }

  protected closeOutside(event: MouseEvent): void {
    const dialog = this.dialog().nativeElement;
    if (event.target === dialog) dialog.close();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) return;
    if (event.key === 'Escape') {
      // A search field uses the first Escape to clear its text.
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const stops = [
      this.input().nativeElement,
      ...dialog.querySelectorAll<HTMLElement>('.doq-search-result'),
    ];
    const current = stops.findIndex((stop) => stop === this.#document.activeElement);
    event.preventDefault();
    stops[current + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  }

  protected onShortcut(event: KeyboardEvent): void {
    if (event.key?.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
    if (event.altKey || event.shiftKey || event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? ''))
      return;
    event.preventDefault();
    this.open();
  }
}
