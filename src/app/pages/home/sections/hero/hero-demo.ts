import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import {
  MoveAnimationDirective,
  MoveEnterDirective,
  MoveHoverDirective,
  MoveLeaveDirective,
  MovePresenceDirective,
  MoveTapDirective,
  MoveVariantsDirective,
} from 'movement';
import { VoltNativeButton } from '@voltui/components';
import { LmnCheckIcon } from 'lumen-icons/check';

const STEPS = ['Check the links', 'Build the site', 'Publish'] as const;
const STEP_MS = 750;

/**
 * The first thing that moves on the site is the library: one signal (`completed`) drives every
 * animation in this card. It plays once after hydration, and again on request. The card itself is
 * server-rendered in its resting state, so nothing flickers when the application takes over.
 */
@Component({
  selector: 'app-hero-demo',
  imports: [
    MoveAnimationDirective,
    MoveEnterDirective,
    MoveHoverDirective,
    MoveLeaveDirective,
    MovePresenceDirective,
    MoveTapDirective,
    MoveVariantsDirective,
    VoltNativeButton,
    LmnCheckIcon,
  ],
  template: `
    <div
      class="border-border bg-surface rounded-2xl border p-5 text-left shadow-2xl sm:p-6"
      role="group"
      aria-label="Live example: publishing a page"
      data-testid="hero-demo"
      [attr.data-completed]="completed()"
    >
      <div class="flex items-center justify-between gap-3">
        <p class="font-display text-text m-0 font-semibold">Release notes</p>
        <span class="relative h-6 w-14">
          <span *movePresence="finished()" class="absolute inset-0">
            <span
              class="bg-success/15 text-success flex h-6 items-center justify-center rounded-full text-xs font-medium"
              moveEnter="zoom-in"
              moveLeave="fade-up"
              moveDuration="250ms"
              >Live</span
            >
          </span>
        </span>
      </div>

      <div class="bg-border my-5 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        <div
          class="bg-accent h-full origin-left"
          [moveAnimation]="{
            initial: { scaleX: 0 },
            animate: { scaleX: completed() / steps.length },
            duration: 600,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }"
        ></div>
      </div>

      <ol class="m-0 list-none space-y-3 p-0">
        @for (step of steps; track step; let i = $index) {
          <li
            class="flex items-center gap-3"
            [moveVariants]="{ rest: { x: 0 }, active: { x: 8 } }"
            [moveVariant]="active() === i ? 'active' : 'rest'"
            moveDuration="300ms"
          >
            <span
              class="border-border relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
            >
              <span *movePresence="completed() > i" class="absolute inset-0">
                <span
                  class="bg-accent flex h-full w-full items-center justify-center rounded-full text-white"
                  moveEnter="zoom-in"
                  moveLeave="zoom-out"
                  moveDuration="250ms"
                >
                  <lmn-check [size]="14" ariaLabel="Done" />
                </span>
              </span>
            </span>
            <span class="text-text text-sm">{{ step }}</span>
          </li>
        }
      </ol>

      <button
        voltButton
        class="mt-6 w-full"
        type="button"
        moveWhileHover="lift"
        moveWhileTap="press"
        (click)="run()"
      >
        {{ started() ? 'Publish again' : 'Publish' }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroDemo {
  protected readonly steps = STEPS;
  protected readonly completed = signal(0);
  protected readonly started = signal(false);
  readonly #running = signal(false);
  protected readonly finished = computed(() => this.completed() === STEPS.length);
  /** The step in progress, or -1. */
  protected readonly active = computed(() => (this.#running() ? this.completed() : -1));
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      // Someone who asked for less motion starts it, or not, with the button.
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.#timer = setTimeout(() => this.run(), 900);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#timer));
  }

  protected run(): void {
    clearTimeout(this.#timer);
    this.started.set(true);
    this.completed.set(0);
    this.#running.set(true);
    this.#next();
  }

  #next(): void {
    this.#timer = setTimeout(() => {
      this.completed.update((count) => count + 1);
      if (this.finished()) this.#running.set(false);
      else this.#next();
    }, STEP_MS);
  }
}
