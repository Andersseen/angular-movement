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
 * lists cascade without index bookkeeping. Children that use `moveInView` are ordered among the ones
 * that scroll into view together, so a late child never waits for the whole list.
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

  register(el: HTMLElement): void {
    this.#children.add(el);
  }

  unregister(el: HTMLElement): void {
    this.#children.delete(el);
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

    const list = Array.from(this.#children).sort(compareDocumentOrder);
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
