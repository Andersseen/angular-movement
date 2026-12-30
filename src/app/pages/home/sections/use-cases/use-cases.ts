import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoveInViewDirective, MoveTextDirective } from 'movement';
import { VoltBadge, VoltNativeButton } from '@voltui/components';
import { HomeTemplates } from '../templates/templates';
import { type UseCaseId, UseCaseMiniature } from './use-case-miniature';
import { SpotlightDirective } from '../../../../shared/spotlight/spotlight.directive';

interface UseCase {
  id: UseCaseId;
  title: string;
  purpose: string;
  api: string;
  demo: string;
  docs: string;
  snippet: string;
}

/**
 * "What you can build" as a bento grid. Each tile carries a miniature of its use case that plays while
 * the tile is active: hovered or focused or, where nothing can hover, crossing the middle of the screen.
 * One plays at a time. With reduced motion every miniature shows its final state.
 */
@Component({
  selector: 'app-use-cases',
  imports: [
    RouterLink,
    HomeTemplates,
    MoveInViewDirective,
    MoveTextDirective,
    VoltBadge,
    VoltNativeButton,
    SpotlightDirective,
    UseCaseMiniature,
  ],
  template: `
    <section class="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
      <div class="mb-12 max-w-2xl">
        <h2
          class="font-display text-text mb-4 text-3xl font-bold tracking-tight md:text-5xl"
          moveText="fade-up"
          moveTextSplit="words"
          [moveTextStagger]="45"
        >
          What you can build
        </h2>
        <p class="text-text-muted text-lg leading-relaxed" moveInView="fade-up">
          A short list of interface problems the library is good at. Each tile shows one in
          miniature; open its live demo or the documentation for the real thing.
        </p>
      </div>

      <div class="bento grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        @for (item of cases; track item.id) {
          <article
            #tile
            appSpotlight
            class="bento-tile"
            [class]="'bento-' + item.id"
            [class.is-on]="active() === item.id"
            moveInView="fade-up"
            (pointerenter)="point($event, item.id)"
            (pointerleave)="point($event, null)"
            (focusin)="pointed.set(item.id)"
            (focusout)="pointed.set(null)"
          >
            <div class="bento-stage" aria-hidden="true">
              <app-use-case-miniature [id]="item.id" [on]="on(item.id)" />
            </div>

            <div class="bento-body">
              <div class="flex items-start justify-between gap-3">
                <h3 class="font-display text-text m-0 text-lg font-semibold">{{ item.title }}</h3>
                <volt-badge variant="success">Stable</volt-badge>
              </div>
              <p class="text-text-muted m-0 text-sm leading-relaxed">{{ item.purpose }}</p>
              <code class="bento-code">{{ item.snippet }}</code>
              <div class="flex gap-2">
                <a voltButton size="sm" variant="outline" [routerLink]="item.demo">Live demo</a>
                <a voltButton size="sm" variant="ghost" [routerLink]="item.docs">Docs</a>
              </div>
              <span class="sr-only">Uses {{ item.api }}</span>
            </div>
          </article>
        }
      </div>
      <app-home-templates />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UseCases {
  readonly #window = inject(DOCUMENT).defaultView;
  protected readonly tiles = viewChildren<ElementRef<HTMLElement>>('tile');
  protected readonly pointed = signal<UseCaseId | null>(null);
  /** Tiles across the middle of the screen, on devices without hover. */
  readonly #centred = signal<readonly UseCaseId[]>([]);
  /** Two tiles share a row on a tablet: they take turns. */
  readonly #turn = signal(0);
  readonly #still = signal(false);

  protected readonly active = computed(() => {
    const centred = this.#centred();
    return this.pointed() ?? centred[this.#turn() % centred.length] ?? null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const view = this.#window!;
      this.#still.set(view.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (this.#still() || !view.matchMedia('(hover: none)').matches) return;

      const tiles = this.tiles().map((tile) => tile.nativeElement);
      const inside = new Set<Element>();
      const observer = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries)
            inside[isIntersecting ? 'add' : 'delete'](target);
          this.#turn.set(0);
          this.#centred.set(
            this.cases.filter((_, index) => inside.has(tiles[index])).map(({ id }) => id),
          );
        },
        { rootMargin: '-45% 0px -45% 0px' },
      );
      for (const tile of tiles) observer.observe(tile);
      const turns = view.setInterval(() => {
        if (this.#centred().length > 1) this.#turn.update((turn) => turn + 1);
      }, 2400);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        view.clearInterval(turns);
      });
    });
  }

  /** A finger also enters and leaves, but it leaves as soon as it is lifted. */
  protected point(event: PointerEvent, id: UseCaseId | null): void {
    if (event.pointerType !== 'touch') this.pointed.set(id);
  }

  protected on(id: UseCaseId): boolean {
    return this.#still() || this.active() === id;
  }

  protected readonly cases: readonly UseCase[] = [
    {
      id: 'cards',
      title: 'Interactive cards',
      purpose: 'Lift on hover, press on tap, ring on focus — one attribute each, composable.',
      api: 'moveWhileHover, moveWhileTap, moveWhileFocus',
      demo: '/demos/hover',
      docs: '/docs/guides/interactions',
      snippet: '<div [moveWhileHover]="{ y: [0, -4] }">',
    },
    {
      id: 'drawer',
      title: 'Modals and drawers',
      purpose: 'Keep the panel mounted until its exit animation finishes, then remove it.',
      api: 'movePresence',
      demo: '/demos/presence',
      docs: '/docs/guides/presence',
      snippet: '<aside *movePresence="open" moveLeave="fade-down">',
    },
    {
      id: 'list',
      title: 'Animated lists',
      purpose: 'Add, remove and reorder keyed rows without losing identity mid-exit.',
      api: 'movePresenceFor',
      demo: '/demos/presence-list',
      docs: '/docs/guides/presence',
      snippet: '<li *movePresenceFor="let r of rows(); trackBy: byId">',
    },
    {
      id: 'state',
      title: 'Reactive state',
      purpose: 'Animate between named or object states whenever a signal changes.',
      api: 'moveVariants, moveAnimation',
      demo: '/demos/variants',
      docs: '/docs/guides/variants',
      snippet: '<div [moveVariants]="v" [moveVariant]="state()">',
    },
    {
      id: 'scroll',
      title: 'Scroll reveal and progress',
      purpose: 'Reveal on entry or scrub a progress animation with scroll position.',
      api: 'moveInView, moveScroll',
      demo: '/demos/scroll',
      docs: '/docs/guides/stagger-and-scroll',
      snippet: '<section moveInView="fade-up">',
    },
    {
      id: 'svg',
      title: 'SVG drawing',
      purpose: 'Draw paths and animate icons with presets that normalise SVG transform origins.',
      api: 'movePathDraw, moveIconPulse',
      demo: '/demos/icons',
      docs: '/docs/presets',
      snippet: '<path moveEnter="icon-draw" d="…" />',
    },
  ];
}
