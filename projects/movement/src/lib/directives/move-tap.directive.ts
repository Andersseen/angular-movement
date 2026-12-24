import { DOCUMENT } from '@angular/common';
import { Directive, effect, ElementRef, inject, input, OnDestroy, OnInit } from '@angular/core';
import { MoveKeyframes, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  clearComposedStyle,
  optionalBooleanAttribute,
  prefersReducedMotion,
  resolveMovementConfig,
  resolveMoveFrames,
  reverseFrames,
} from './move-animation.utils';
import { optionalTimeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { continueFrames } from '../engines/continue-frames';
import { AnimationControls } from '../engines/animation-controls';
import { MOVE_PRESENCE_PARENT, MovePresenceChild } from '../tokens/presence.tokens';

/**
 * Plays while the element is pressed with a pointer and reverses on release — press feedback that
 * also works on touch, where there is no hover.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveWhileTap]',
  host: {
    '(pointerdown)': 'onPointerDown()',
    '(pointerup)': 'onPointerUp()',
    '(pointercancel)': 'onPointerUp()',
    '(pointerleave)': 'onPointerUp()',
    '(keydown)': 'onKeyDown($event)',
    '(keyup)': 'onKeyUp($event)',
    '(blur)': 'onPointerUp()',
  },
})
export class MoveTapDirective implements OnDestroy, OnInit, MovePresenceChild {
  /**
   * Preset or keyframes to play. Defaults to `'press'`, so a bare `moveWhileTap` attribute works and
   * the directive can be composed through `hostDirectives` without exposing this input.
   */
  readonly moveWhileTap = input<
    MovePreset | MoveKeyframes,
    MovePreset | MoveKeyframes | '' | null | undefined
  >('press', { transform: (value) => value || 'press' });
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
  readonly moveReverseDuration = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveReverseDuration'),
  });
  readonly moveReverseEasing = input<string | undefined>(undefined);

  readonly #defaults = inject(MOVEMENT_CONFIG);
  readonly #documentRef = inject(DOCUMENT);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #engine = inject(AnimationEngine);
  readonly #presence = inject(MOVE_PRESENCE_PARENT, { optional: true });

  #currentPlayer: AnimationControls | null = null;
  #isTapped = false;

  constructor() {
    effect(() => {
      // Track reactive inputs so a change while tapped restarts the animation.
      this.moveWhileTap();
      this.moveDuration();
      this.moveEasing();
      this.moveDelay();
      this.moveDisabled();
      this.moveSpring();
      this.moveReverseDuration();
      this.moveReverseEasing();

      if (this.#isTapped) {
        this.play(false);
      } else if (this.#currentPlayer) {
        this.play(true);
      }
    });
  }

  ngOnInit(): void {
    this.#presence?.register(this);
  }

  /**
   * Called by `MovePresenceParent` once a `*movePresence` exit begins on this element. Tap has no
   * leave animation of its own to run — it just cancels whatever it's mid-flight and gets out of
   * the way so the real leave animation doesn't race it.
   */
  playLeave(): void {
    this.#currentPlayer?.cancel();
  }

  onPointerDown() {
    if (this.#isTapped) return;
    this.#isTapped = true;
    this.play(false);
  }

  onPointerUp() {
    if (!this.#isTapped) return;
    this.#isTapped = false;
    this.play(true);
  }

  /**
   * Enter and Space press a natively interactive host the way a pointer does. The event is never
   * default-prevented, so the element's own activation still happens.
   */
  onKeyDown(event: KeyboardEvent): void {
    if (!event.repeat && activates(event, this.#host.nativeElement)) this.onPointerDown();
  }

  onKeyUp(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') this.onPointerUp();
  }

  private play(reverse: boolean) {
    const host = this.#host.nativeElement;
    const isReduced = prefersReducedMotion(this.#documentRef);
    const config = resolveMovementConfig(
      this.#defaults,
      {
        duration: this.moveDuration(),
        easing: this.moveEasing(),
        delay: this.moveDelay(),
        disabled: this.moveDisabled(),
      },
      isReduced,
    );

    if (config.disabled) {
      // Motion was turned off while the state was held: release what the gesture left inline.
      if (this.#currentPlayer) {
        this.#currentPlayer.cancel();
        this.#currentPlayer = null;
        const held = resolveMoveFrames(this.moveWhileTap(), 'enter');
        clearComposedStyle(host, Object.keys(held));
      }
      return;
    }

    let frames = resolveMoveFrames(this.moveWhileTap(), 'enter');

    if (reverse) {
      const reverseDuration = this.moveReverseDuration();
      if (reverseDuration === 0) {
        this.#currentPlayer?.cancel();
        clearComposedStyle(host, Object.keys(frames));
        return;
      }
      frames = reverseFrames(frames);
    }

    const reverseConfig = reverse
      ? resolveMovementConfig(
          { ...this.#defaults, duration: 200, easing: 'ease-out', delay: 0 },
          {
            duration: this.moveReverseDuration() ?? this.moveDuration(),
            easing: this.moveReverseEasing(),
            delay: 0,
          },
          isReduced,
        )
      : config;

    // An unfinished gesture carries on from what is on screen, and is cancelled in the process.
    frames = continueFrames(host, this.#currentPlayer, frames, reverse);
    this.#currentPlayer = this.#engine.play(host, frames, {
      config: reverseConfig,
      spring: this.moveSpring(),
      disabled: false,
    });
  }

  ngOnDestroy(): void {
    this.#presence?.unregister(this);
    this.#currentPlayer?.cancel();
  }
}

/** Whether this key activates this element natively. */
function activates(event: KeyboardEvent, host: HTMLElement): boolean {
  if (event.target !== host || (event.key !== 'Enter' && event.key !== ' ')) return false;
  const tag = host.tagName;
  if (tag === 'BUTTON' || tag === 'SUMMARY') return true;
  if (tag === 'INPUT') {
    return ['button', 'submit', 'reset', 'image'].includes((host as HTMLInputElement).type);
  }
  return tag === 'A' && host.hasAttribute('href') && event.key === 'Enter';
}
