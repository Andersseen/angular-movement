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
 * Plays while the element has keyboard focus and reverses when focus leaves.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveWhileFocus]',
  host: {
    '(focusin)': 'onFocus()',
    '(focusout)': 'onBlur()',
  },
})
export class MoveFocusDirective implements OnDestroy, OnInit, MovePresenceChild {
  readonly moveWhileFocus = input.required<MovePreset | MoveKeyframes>();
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
  #isFocused = false;

  constructor() {
    effect(() => {
      // Track reactive inputs so a change while focused restarts the animation.
      this.moveWhileFocus();
      this.moveDuration();
      this.moveEasing();
      this.moveDelay();
      this.moveDisabled();
      this.moveSpring();
      this.moveReverseDuration();
      this.moveReverseEasing();

      if (this.#isFocused) {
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
   * Called by `MovePresenceParent` once a `*movePresence` exit begins on this element. Focus has
   * no leave animation of its own to run — it just cancels whatever it's mid-flight and gets out
   * of the way so the real leave animation doesn't race it.
   */
  playLeave(): void {
    this.#currentPlayer?.cancel();
  }

  onFocus() {
    if (this.#isFocused) return;
    this.#isFocused = true;
    this.play(false);
  }

  onBlur() {
    if (!this.#isFocused) return;
    this.#isFocused = false;
    this.play(true);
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
        const held = resolveMoveFrames(this.moveWhileFocus(), 'enter');
        clearComposedStyle(host, Object.keys(held));
      }
      return;
    }

    let frames = resolveMoveFrames(this.moveWhileFocus(), 'enter');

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
