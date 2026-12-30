import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, inject, input, OnDestroy, OnInit, Injector } from '@angular/core';
import { MoveKeyframes, MoveKeyframeState, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  afterLeaveBindings,
  isMovePresetOrKeyframes,
  isMoveState,
  motionOff,
  optionalBooleanAttribute,
  prefersReducedMotion,
  leavingWith,
  resolveMovementConfig,
  resolveMoveFrames,
  statesToKeyframes,
} from './move-animation.utils';
import { optionalTimeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { playReducedFade, usesReducedFade } from '../engines/reduced-fade';
import { LeaveCycle } from '../engines/leave-cycle';
import { skipsEntrance } from '../engines/server-elements';
import { AnimationControls } from '../engines/animation-controls';
import { MOVE_STAGGER_PARENT } from '../tokens/stagger.tokens';
import { MOVE_PRESENCE_PARENT, MovePresenceChild } from '../tokens/presence.tokens';
import { MOVE_VARIANTS_PARENT } from '../tokens/variants.tokens';
import { warnOnChangeAfterPlay } from '../dev-warn';

/**
 * Plays an entrance when the element is created and, inside `*movePresence`, a leave before it is
 * removed — the one-attribute `[move]` / `[moveAnimate]` shorthand.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[move],[moveAnimate]',
})
export class MoveAnimateDirective implements OnDestroy, OnInit, MovePresenceChild {
  readonly move = input<MovePreset | MoveKeyframes | undefined>(undefined);
  readonly moveAnimate = input<string | MoveKeyframes | MoveKeyframeState | undefined>(undefined);
  readonly moveInitial = input<MoveKeyframeState | undefined>(undefined);
  readonly moveExit = input<MoveKeyframeState | undefined>(undefined);
  readonly moveAnimateLeave = input<MovePreset | MoveKeyframes | undefined>(undefined);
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
  readonly #engine = inject(AnimationEngine);
  readonly #injector = inject(Injector);
  readonly #stagger = inject(MOVE_STAGGER_PARENT, { optional: true });
  readonly #presence = inject(MOVE_PRESENCE_PARENT, { optional: true });
  readonly #variantsParent = inject(MOVE_VARIANTS_PARENT, { optional: true, self: true });

  #config = this.#defaults;
  /** The part of `#config.delay` that comes from the group it entered with. */
  #staggerDelay = 0;
  #enterPlayer: AnimationControls | null = null;
  readonly #cycle = new LeaveCycle(this.#engine, this.#host.nativeElement);
  /** Bumped by every leave, cancel and destroy so a deferred leave can tell it is stale. */
  #leaveToken = 0;
  #played = false;
  #destroyed = false;

  ngOnInit(): void {
    // Only the entrance is one-shot. `moveDisabled` and the exit inputs are read when the element
    // leaves, so changing them is legitimate and must not warn.
    warnOnChangeAfterPlay(
      this.#injector,
      'moveAnimate',
      () => [this.move(), this.moveAnimate(), this.moveInitial()],
      () => this.#played,
    );

    // If moveVariants is on the same host, let it handle animation. Do not
    // register with stagger/presence so we don't create no-op entries.
    if (this.#variantsParent) {
      return;
    }

    this.#stagger?.register(this.#host.nativeElement);
    this.#presence?.register(this);

    Promise.resolve().then(() => {
      // Created and destroyed in one tick: nothing would ever cancel what starts here.
      if (this.#destroyed) return;

      const staggerDelay = (this.#staggerDelay =
        this.#stagger?.getEnterDelay(this.#host.nativeElement) ?? 0);
      this.#played = true;

      this.#config = resolveMovementConfig(
        this.#defaults,
        {
          duration: this.moveDuration(),
          easing: this.moveEasing(),
          delay: (this.moveDelay() ?? 0) + staggerDelay,
          disabled: this.moveDisabled(),
        },
        prefersReducedMotion(this.#documentRef),
      );

      const frames = this.resolveEnterFrames();
      if (!frames) return;

      const skip = skipsEntrance(this.#defaults, this.#host.nativeElement);
      if (!skip && usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled())) {
        const host = this.#host.nativeElement;
        this.#enterPlayer = playReducedFade(
          this.#engine,
          host,
          frames,
          'enter',
          this.#config.delay,
        );
        return;
      }

      this.#enterPlayer = this.#engine.play(this.#host.nativeElement, frames, {
        config: this.#config,
        spring: this.moveSpring(),
        disabled: this.#config.disabled || skip,
      });
    });
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    this.#leaveToken += 1;
    this.#stagger?.unregister(this.#host.nativeElement);
    this.#presence?.unregister(this);
    this.#enterPlayer?.cancel();
    this.#cycle.cancel();
  }

  playLeave(): Promise<void> {
    if (this.#variantsParent) {
      return Promise.resolve();
    }

    const token = ++this.#leaveToken;
    const leaveDelay = this.#stagger?.leave(this.#host.nativeElement);

    // See `afterLeaveBindings`: `moveDisabled` is read as it is when the item leaves, not as it was
    // when it entered, so `[moveDisabled]="!changed()"` can skip a hydrated entrance and still exit.
    return afterLeaveBindings().then(() => {
      if (token !== this.#leaveToken) return;

      const fade = usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled());
      if (this.#leaveDisabled() && !fade) return;

      const frames = this.resolveLeaveFrames();
      if (!frames) return;

      return this.#cycle.leave(this.#enterPlayer, frames, {
        config: leavingWith(this.#config, this.#staggerDelay, leaveDelay?.()),
        spring: this.moveSpring(),
        fade,
      })?.finished;
    });
  }

  cancelLeave(): void {
    this.#leaveToken += 1;
    const fade = usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled());
    this.#cycle.back(this.#leaveDisabled() && !fade);
  }

  #leaveDisabled(): boolean {
    return (
      prefersReducedMotion(this.#documentRef) || motionOff(this.#defaults, this.moveDisabled())
    );
  }

  private resolveEnterFrames(): MoveKeyframes | null {
    const initial = this.moveInitial();
    const animate = this.moveAnimate();

    if (initial && isMoveState(animate)) {
      const frames = statesToKeyframes(initial, animate);
      return Object.keys(frames).length > 0 ? frames : null;
    }

    return resolveMoveFrames(this.resolveEnterInput(), 'enter');
  }

  private resolveLeaveFrames(): MoveKeyframes | null {
    const exit = this.moveExit();
    const animate = this.moveAnimate();

    if (exit && isMoveState(animate)) {
      const frames = statesToKeyframes(animate, exit);
      return Object.keys(frames).length > 0 ? frames : null;
    }

    return resolveMoveFrames(this.resolveLeaveInput(), 'leave');
  }

  private resolveEnterInput(): MovePreset | MoveKeyframes {
    const animate = this.moveAnimate();
    if (animate !== undefined && isMovePresetOrKeyframes(animate)) return animate;
    return this.move() ?? 'none';
  }

  private resolveLeaveInput(): MovePreset | MoveKeyframes {
    return this.moveAnimateLeave() ?? this.resolveEnterInput();
  }
}
