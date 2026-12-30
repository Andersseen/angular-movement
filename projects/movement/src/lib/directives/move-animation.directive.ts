import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, effect, inject, input, OnDestroy, OnInit } from '@angular/core';
import { MoveAnimationConfig, MoveKeyframeState, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  afterLeaveBindings,
  optionalBooleanAttribute,
  motionOff,
  prefersReducedMotion,
  leavingWith,
  resolveMovementConfig,
  statesToKeyframes,
} from './move-animation.utils';
import { AnimationEngine } from '../engines/animation-engine.service';
import { playReducedFade, usesReducedFade } from '../engines/reduced-fade';
import { continueFrames } from '../engines/continue-frames';
import { LeaveCycle } from '../engines/leave-cycle';
import { skipsEntrance } from '../engines/server-elements';
import { AnimationControls } from '../engines/animation-controls';
import { MOVE_STAGGER_PARENT } from '../tokens/stagger.tokens';
import { MOVE_PRESENCE_PARENT, MovePresenceChild } from '../tokens/presence.tokens';
import { optionalTimeAttribute, resolveTime } from '../move-time';

/**
 * Framer Motion-style state animation: give it `initial`, `animate` and optional `exit` states,
 * and it animates to `animate` whenever the bound object changes.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveAnimation]',
})
export class MoveAnimationDirective implements OnInit, OnDestroy, MovePresenceChild {
  readonly moveAnimation = input.required<MoveAnimationConfig>();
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
  readonly #stagger = inject(MOVE_STAGGER_PARENT, { optional: true });
  readonly #presence = inject(MOVE_PRESENCE_PARENT, { optional: true });

  #config = this.#defaults;
  /** The part of `#config.delay` that comes from `moveStagger`. */
  #staggerDelay = 0;
  #enterPlayer: AnimationControls | null = null;
  readonly #cycle = new LeaveCycle(this.#engine, this.#host.nativeElement);
  /** Bumped by every leave, cancel and destroy so a deferred leave can tell it is stale. */
  #leaveToken = 0;
  /** The last `animate` state acted on, and the origin of the next transition. */
  #previousAnimate: MoveKeyframeState | null = null;
  #entered = false;
  #destroyed = false;

  constructor() {
    effect(() => {
      const cfg = this.moveAnimation();

      // Read the config inputs so a change to any of them refreshes `#config`. It will not by
      // itself replay anything — only a changed `animate` state does that.
      this.moveDuration();
      this.moveEasing();
      this.moveDelay();
      this.moveDisabled();
      this.moveSpring();

      // Deferred so sibling directives have registered with the stagger parent before the delay
      // is read, matching what the enter animation did when it lived in ngOnInit.
      Promise.resolve().then(() => this.#applyAnimate(cfg));
    });
  }

  ngOnInit(): void {
    this.#stagger?.register(this.#host.nativeElement);
    this.#presence?.register(this);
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
    const token = ++this.#leaveToken;
    const leaveDelay = this.#stagger?.leave(this.#host.nativeElement);

    // See `afterLeaveBindings`: `moveDisabled` and `exit` are read as they are when the item
    // leaves, not as they were when it entered.
    return afterLeaveBindings().then(() => {
      if (token !== this.#leaveToken) return;

      const cfg = this.moveAnimation();
      const fade = usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled());
      if (!cfg.exit || !cfg.animate || (this.#leaveDisabled() && !fade)) return;

      const frames = statesToKeyframes(cfg.animate, cfg.exit);
      if (Object.keys(frames).length === 0) return;

      return this.#cycle.leave(this.#enterPlayer, frames, {
        config: leavingWith(this.#config, this.#staggerDelay, leaveDelay?.()),
        spring: this.moveSpring() ?? cfg.spring,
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

  #applyAnimate(cfg: MoveAnimationConfig): void {
    // Deferred by a microtask, so the host may be gone; nothing would cancel what starts here.
    if (this.#destroyed) return;

    // A later change of state is ordered among every child, as they usually change together.
    const host = this.#host.nativeElement;
    const staggerDelay = (this.#staggerDelay =
      (this.#previousAnimate
        ? this.#stagger?.getDelay(host)
        : this.#stagger?.getEnterDelay(host)) ?? 0);

    this.#config = resolveMovementConfig(
      this.#defaults,
      {
        duration: this.moveDuration() ?? resolveTime(cfg.duration),
        easing: this.moveEasing() ?? cfg.easing,
        delay: (this.moveDelay() ?? resolveTime(cfg.delay) ?? 0) + staggerDelay,
        disabled: this.moveDisabled(),
      },
      prefersReducedMotion(this.#documentRef),
    );

    const animate = cfg.animate;
    if (!animate) return;

    // Templates usually pass an object literal, which is a fresh reference on every change
    // detection pass. Comparing by value is what keeps that from replaying the animation
    // continuously now that this runs in an effect rather than once in ngOnInit.
    const changed = !this.#previousAnimate || !sameState(this.#previousAnimate, animate);
    const from = this.#previousAnimate ?? cfg.initial;
    const skip = !this.#previousAnimate && skipsEntrance(this.#defaults, this.#host.nativeElement);

    this.#previousAnimate = animate;

    // Without `initial` there is nothing to animate *from* on the first render, so the element
    // simply starts at `animate`. A later change still animates, using the previous state.
    if (!changed || !from) return;

    const next = statesToKeyframes(from, animate);
    if (Object.keys(next).length === 0) return;

    const running = this.#cycle.returning;
    if (running) this.#cycle.forget();
    const interrupted = running ?? this.#enterPlayer;
    if (this.#config.disabled) interrupted?.cancel();
    const frames = continueFrames(this.#host.nativeElement, interrupted, next);

    if (!skip && usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled())) {
      this.#enterPlayer = playReducedFade(
        this.#engine,
        this.#host.nativeElement,
        frames,
        this.#entered ? 'other' : 'enter',
        this.#config.delay,
      );
      this.#entered = true;
      return;
    }
    this.#entered = true;
    this.#enterPlayer = this.#engine.play(this.#host.nativeElement, frames, {
      config: this.#config,
      spring: this.moveSpring() ?? cfg.spring,
      disabled: this.#config.disabled || skip,
    });
  }
}

/** Shallow value equality over the union of both states' keys. */
function sameState(a: MoveKeyframeState, b: MoveKeyframeState): boolean {
  if (a === b) return true;

  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[key] !== b[key]) return false;
  }

  return true;
}
