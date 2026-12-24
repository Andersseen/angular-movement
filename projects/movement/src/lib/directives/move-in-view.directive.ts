import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Directive,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  Injector,
} from '@angular/core';
import { MoveKeyframes, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  applyInitialStyles,
  booleanAttribute,
  clearInitialStyles,
  optionalBooleanAttribute,
  prefersReducedMotion,
  resolveMovementConfig,
  resolveMoveFrames,
} from './move-animation.utils';
import { optionalTimeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { isOnScreen, skipsEntrance } from '../engines/server-elements';
import { AnimationControls } from '../engines/animation-controls';
import { warnOnChangeAfterPlay } from '../dev-warn';
import { MOVE_STAGGER_PARENT } from '../tokens/stagger.tokens';

/**
 * Plays when the element scrolls into view, once or every time, using an IntersectionObserver.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveInView]',
})
export class MoveInViewDirective implements OnDestroy, OnInit {
  readonly moveInView = input<MovePreset | MoveKeyframes>('none');
  readonly moveInViewMargin = input<string>('0px');
  readonly moveInViewOnce = input<boolean, unknown>(true, { transform: booleanAttribute });
  /** CSS selector for the IntersectionObserver root (for inner scrollable containers). */
  readonly moveInViewRoot = input<string | null>(null);

  readonly moveDuration = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveDuration'),
  });
  readonly moveEasing = input<string | undefined>(undefined);
  readonly moveDelay = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveDelay'),
  });
  readonly moveDisabled = input<boolean | undefined, unknown>(undefined, {
    transform: optionalBooleanAttribute,
  });
  readonly moveSpring = input<MoveSpring | undefined>(undefined);

  readonly #defaults = inject(MOVEMENT_CONFIG);
  readonly #documentRef = inject(DOCUMENT);
  readonly #platformId = inject(PLATFORM_ID);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #engine = inject(AnimationEngine);
  readonly #injector = inject(Injector);
  readonly #stagger = inject(MOVE_STAGGER_PARENT, { optional: true });

  #player: AnimationControls | null = null;
  #observer: IntersectionObserver | null = null;
  #frames: MoveKeyframes | null = null;
  #isAnimated = false;
  /** Withdraws this element from the stagger group it is waiting in. */
  #withdraw: (() => void) | null = null;

  ngOnInit(): void {
    warnOnChangeAfterPlay(
      this.#injector,
      'moveInView',
      this.moveInView,
      () => this.#frames !== null,
    );

    if (!isPlatformBrowser(this.#platformId) || this.moveDisabled()) return;

    const isReduced = prefersReducedMotion(this.#documentRef);
    if (isReduced) return;

    this.#frames = resolveMoveFrames(this.moveInView(), 'enter');

    // Already painted: only the observer can tell, without a layout read here, whether it is seen.
    let painted = skipsEntrance(this.#defaults, this.#host.nativeElement);
    if (!painted) this.#hideUntilSeen();

    const rootSelector = this.moveInViewRoot();
    const rootEl = rootSelector ? this.#documentRef.querySelector(rootSelector) : null;

    this.#observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (painted) {
          painted = false;
          if (entry.isIntersecting || isOnScreen(entry, rootEl)) {
            this.#isAnimated = true;
            this.#player = this.#engine.play(this.#host.nativeElement, this.#frames!, {
              disabled: true,
            });
            if (this.moveInViewOnce()) this.#observer?.disconnect();
            return;
          }
          this.#hideUntilSeen();
        }
        if (entry.isIntersecting && !this.#isAnimated) {
          this.#isAnimated = true;
          if (this.#stagger) {
            this.#withdraw = this.#stagger.enter(this.#host.nativeElement, (delay) =>
              this.#playAnimation(delay),
            );
          } else {
            this.#playAnimation(0);
          }
          if (this.moveInViewOnce()) {
            this.#observer?.disconnect();
          }
        } else if (!entry.isIntersecting && !this.moveInViewOnce() && this.#isAnimated) {
          // Reset to initial state for re-animation
          this.#withdraw?.();
          this.#player?.cancel();
          this.#player = null;
          this.#isAnimated = false;
          this.#hideUntilSeen();
        }
      },
      {
        root: rootEl as HTMLElement | null,
        rootMargin: this.moveInViewMargin(),
        threshold: 0,
      },
    );

    this.#observer.observe(this.#host.nativeElement);
  }

  /**
   * Applies the initial (often invisible) state directly to the DOM, without creating a player. Not
   * under the kill switch: nothing will animate, so content must never wait to be seen.
   */
  #hideUntilSeen(): void {
    if (!this.#frames || this.#defaults.disabled) return;
    applyInitialStyles(this.#host.nativeElement, this.#frames);
  }

  #playAnimation(staggerDelay: number): void {
    if (!this.#frames) return;

    // Re-checked here (not just at ngOnInit) so a preference toggled between mount and the
    // element actually intersecting is still honored.
    const isReduced = prefersReducedMotion(this.#documentRef);
    const config = resolveMovementConfig(
      this.#defaults,
      {
        duration: this.moveDuration(),
        easing: this.moveEasing(),
        delay: (this.moveDelay() ?? 0) + staggerDelay,
        disabled: this.moveDisabled(),
      },
      isReduced,
    );

    // Clear inline styles before animating so WAAPI can take over cleanly
    clearInitialStyles(this.#host.nativeElement, this.#frames);

    this.#player = this.#engine.play(this.#host.nativeElement, this.#frames, {
      config,
      spring: this.moveSpring(),
      // The engine keys off this flag, not `config.disabled` — a hardcoded `false` here would
      // silently ignore `MOVEMENT_CONFIG.disabled` (the app-wide kill switch).
      disabled: config.disabled,
    });
  }

  ngOnDestroy(): void {
    this.#observer?.disconnect();
    this.#withdraw?.();
    this.#player?.cancel();
  }
}
