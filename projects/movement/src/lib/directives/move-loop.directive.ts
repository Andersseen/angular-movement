import { Directive, effect, ElementRef, inject, input, OnDestroy } from '@angular/core';
import { MoveKeyframes, MovePreset, MoveRepeatType, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  numberAttribute,
  optionalBooleanAttribute,
  resolveMovementConfig,
  resolveMoveFrames,
} from './move-animation.utils';
import { optionalTimeAttribute, timeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';
import { MotionPreference } from '../engines/motion-preference';

/**
 * Repeats a preset or keyframes — endlessly or a set number of times, restarting or reversing each
 * cycle.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveLoop]',
})
export class MoveLoopDirective implements OnDestroy {
  readonly moveLoop = input<MovePreset | MoveKeyframes>('none');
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

  /**
   * `'loop'` (default) restarts each cycle from the first keyframe. `'reverse'` alternates, so the
   * animation plays back down to its start — what breathing, pulsing and yoyo effects need.
   */
  readonly moveLoopType = input<MoveRepeatType>('loop');
  /** Pause between cycles — a `MoveTime`: a number is milliseconds, or `"150ms"` / `"0.15s"`. */
  readonly moveLoopDelay = input<number, unknown>(0, {
    transform: timeAttribute('moveLoopDelay', 0),
  });
  /** Cycle count. Defaults to endless, which is what makes it a loop. */
  readonly moveLoopCount = input<number, unknown>(Infinity, {
    transform: (value) => {
      const parsed = numberAttribute(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : Infinity;
    },
  });

  readonly #defaults = inject(MOVEMENT_CONFIG);
  readonly #motion = inject(MotionPreference);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #engine = inject(AnimationEngine);

  #player: AnimationControls | null = null;

  constructor() {
    effect(() => {
      this.#player?.cancel();
      this.#player = null;

      const frames = resolveMoveFrames(this.moveLoop(), 'loop');

      // Skip noop presets to avoid creating an infinite animation that does nothing
      if (this.moveLoop() === 'none' || Object.keys(frames).length === 0) {
        return;
      }

      this.moveLoopType();
      this.moveLoopDelay();
      this.moveLoopCount();

      const config = resolveMovementConfig(
        this.#defaults,
        {
          duration: this.moveDuration(),
          easing: this.moveEasing(),
          delay: this.moveDelay(),
          disabled: this.moveDisabled(),
        },
        // Tracked: an endless loop must stop when the preference turns on, not at its next start.
        this.#motion.reduced(),
      );

      this.#player = this.#engine.play(this.#host.nativeElement, frames, {
        config,
        spring: this.moveSpring(),
        disabled: config.disabled,
        repeat: {
          repeat: this.moveLoopCount(),
          repeatType: this.moveLoopType(),
          repeatDelay: this.moveLoopDelay(),
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.#player?.cancel();
  }
}
