import { DOCUMENT } from '@angular/common';
import { Directive, forwardRef, inject, input, OnDestroy } from '@angular/core';
import { MoveSpring } from '../presets/presets.types';
import { compareDocumentOrder } from './move-animation.utils';
import { normalizeTime, optionalTimeAttribute } from '../move-time';
import { MOVE_STAGGER_PARENT, MoveStaggerProvider } from '../tokens/stagger.tokens';

/**
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export type MoveStaggerDirection = 'first' | 'last' | 'center';

/**
 * Gives each animated child a delay from its DOM order, from the first, last or centre child, so
 * lists cascade without index bookkeeping. Only the children that enter together count: a row added
 * to a long list enters at once, and one that is removed leaves at once. With `moveInView` they are the
 * ones that scroll into view together.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveStagger]',
  providers: [
    {
      provide: MOVE_STAGGER_PARENT,
      useExisting: forwardRef(() => MoveStaggerDirective),
    },
  ],
})
export class MoveStaggerDirective implements MoveStaggerProvider, OnDestroy {
  /**
   * Delay between consecutive children — a `MoveTime`: a number is milliseconds, or
   * `"80ms"` / `"0.08s"`. A bare `moveStagger` attribute uses the 100ms default.
   */
  readonly moveStagger = input<number | MoveSpring | '', unknown>(100, {
    transform: (value) => {
      if (value === '' || (typeof value === 'object' && value !== null)) {
        return value as MoveSpring | '';
      }
      return normalizeTime('moveStagger', value) ?? '';
    },
  });
  /** Overrides `moveStagger`'s step — same `MoveTime` units. */
  readonly moveStaggerStep = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveStaggerStep'),
  });
  readonly moveStaggerDirection = input<MoveStaggerDirection>('first');

  readonly #view = inject(DOCUMENT).defaultView;
  #children = new Set<HTMLElement>();
  /** Elements that entered the viewport and wait for the rest of their group. */
  readonly #entering = new Map<HTMLElement, (delay: number) => void>();
  #frame: number | null = null;
  /** The group each child arrived with. */
  readonly #arrivals = new WeakMap<HTMLElement, Set<HTMLElement>>();
  /** The groups that this change-detection pass is still filling. */
  readonly #open: Record<'arriving' | 'leaving', Set<HTMLElement> | null> = {
    arriving: null,
    leaving: null,
  };

  register(el: HTMLElement): void {
    this.#children.add(el);
    this.#arrivals.set(el, this.#join('arriving', el));
  }

  unregister(el: HTMLElement): void {
    this.#children.delete(el);
    this.#arrivals.get(el)?.delete(el);
  }

  /**
   * Each child has its own IntersectionObserver, and the browser runs all their callbacks in one task
   * with microtasks in between, so the group is only complete on the next frame.
   */
  enter(el: HTMLElement, play: (delay: number) => void): () => void {
    this.#entering.set(el, play);
    this.#frame ??=
      this.#view?.requestAnimationFrame(() => {
        this.#frame = null;
        const group = Array.from(this.#entering).sort(([a], [b]) => compareDocumentOrder(a, b));
        this.#entering.clear();
        group.forEach(([, start], index) => start(this.#delayAt(index, group.length)));
      }) ?? null;

    return () => {
      if (this.#entering.get(el) === play) this.#entering.delete(el);
    };
  }

  ngOnDestroy(): void {
    if (this.#frame !== null) this.#view?.cancelAnimationFrame(this.#frame);
    this.#entering.clear();
  }

  getDelay(el: HTMLElement): number {
    if (!this.#children.has(el)) return 0;

    return this.#delayIn(this.#children, el);
  }

  getEnterDelay(el: HTMLElement): number {
    const group = this.#arrivals.get(el);
    return group?.has(el) ? this.#delayIn(group, el) : 0;
  }

  leave(el: HTMLElement): () => number {
    const group = this.#join('leaving', el);
    return () => this.#delayIn(group, el);
  }

  /** A pass is synchronous, so the group is closed by the first microtask after it. */
  #join(kind: 'arriving' | 'leaving', el: HTMLElement): Set<HTMLElement> {
    let group = this.#open[kind];
    if (!group) {
      group = this.#open[kind] = new Set();
      Promise.resolve().then(() => (this.#open[kind] = null));
    }
    return group.add(el);
  }

  #delayIn(group: Set<HTMLElement>, el: HTMLElement): number {
    const list = Array.from(group).sort(compareDocumentOrder);
    return this.#delayAt(list.indexOf(el), list.length);
  }

  #delayAt(index: number, total: number): number {
    const staggerConfig = this.moveStaggerStep() ?? this.moveStagger();
    const staggerTime = typeof staggerConfig === 'number' ? staggerConfig : 100;

    const direction = this.moveStaggerDirection();

    let staggerIndex = index;
    if (direction === 'last') {
      staggerIndex = total - 1 - index;
    } else if (direction === 'center') {
      const center = (total - 1) / 2;
      staggerIndex = Math.abs(index - center);
    }

    return staggerIndex * staggerTime;
  }
}
