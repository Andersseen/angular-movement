import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, inject, input, OnDestroy, OnInit } from '@angular/core';
import { MoveKeyframes, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  afterLeaveBindings,
  motionOff,
  optionalBooleanAttribute,
  prefersReducedMotion,
  resolveMovementConfig,
  resolveMoveFrames,
} from './move-animation.utils';
import { optionalTimeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { usesReducedFade } from '../engines/reduced-fade';
import { entranceOf } from '../engines/active-player-registry';
import { LeaveCycle } from '../engines/leave-cycle';
import { MOVE_PRESENCE_PARENT, MovePresenceChild } from '../tokens/presence.tokens';

/**
 * Plays a preset or keyframes before the element is removed; inside `*movePresence` the view waits
 * for it to finish.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveLeave]',
})
export class MoveLeaveDirective implements OnDestroy, OnInit, MovePresenceChild {
  readonly moveLeave = input<MovePreset | MoveKeyframes>('none');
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
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #presence = inject(MOVE_PRESENCE_PARENT, { optional: true });

  readonly #cycle = new LeaveCycle(inject(AnimationEngine), this.#host.nativeElement);
  /** Bumped by every leave, cancel and destroy so a deferred leave can tell it is stale. */
  #leaveToken = 0;

  ngOnInit(): void {
    this.#presence?.register(this);
  }

  ngOnDestroy(): void {
    this.#leaveToken += 1;
    this.#presence?.unregister(this);
    this.#cycle.cancel();
  }

  playLeave(): Promise<void> {
    const token = ++this.#leaveToken;

    // See `afterLeaveBindings`: the inputs are read once the leaving view has been refreshed.
    return afterLeaveBindings().then(() => {
      if (token !== this.#leaveToken) return;

      const config = resolveMovementConfig(
        this.#defaults,
        {
          duration: this.moveDuration(),
          easing: this.moveEasing(),
          delay: this.moveDelay(),
          disabled: this.moveDisabled(),
        },
        prefersReducedMotion(this.#documentRef),
      );
      const fade = usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled());
      if (config.disabled && !fade) return;

      const frames = resolveMoveFrames(this.moveLeave(), 'leave');
      return this.#cycle.leave(entranceOf(this.#host.nativeElement), frames, {
        config,
        spring: this.moveSpring(),
        fade,
      })?.finished;
    });
  }

  cancelLeave(): void {
    this.#leaveToken += 1;
    const fade = usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled());
    const off =
      prefersReducedMotion(this.#documentRef) || motionOff(this.#defaults, this.moveDisabled());
    this.#cycle.back(off && !fade);
  }
}
