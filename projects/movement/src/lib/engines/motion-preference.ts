import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, Signal, signal } from '@angular/core';

/**
 * Internal — not barrel-exported. The OS reduced-motion preference as a signal, for motion that has
 * no end of its own (loops, scroll-linked effects) and so has to react to a change while running.
 * Everything that plays once reads `prefersReducedMotion()` when it starts instead.
 *
 * One listener for the whole application, removed with it.
 */
@Injectable({ providedIn: 'root' })
export class MotionPreference {
  readonly #reduced = signal(false);
  readonly reduced: Signal<boolean> = this.#reduced.asReadonly();

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    if (typeof view?.matchMedia !== 'function') return;

    const query = view.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => this.#reduced.set(query.matches);
    update();
    query.addEventListener?.('change', update);
    inject(DestroyRef).onDestroy(() => query.removeEventListener?.('change', update));
  }
}
