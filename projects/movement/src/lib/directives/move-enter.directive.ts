import { DOCUMENT } from '@angular/common';
import { Directive, ElementRef, inject, input, OnDestroy, OnInit, Injector } from '@angular/core';
import { MoveKeyframes, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  optionalBooleanAttribute,
  prefersReducedMotion,
  resolveMovementConfig,
  resolveMoveFrames,
} from './move-animation.utils';
import { optionalTimeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { playReducedFade, usesReducedFade } from '../engines/reduced-fade';
import { registerEntrance } from '../engines/active-player-registry';
import { skipsEntrance } from '../engines/server-elements';
import { AnimationControls } from '../engines/animation-controls';
import { MOVE_STAGGER_PARENT } from '../tokens/stagger.tokens';
import { warnOnChangeAfterPlay } from '../dev-warn';

/**
 * Plays a preset or keyframes once, when the element is created.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveEnter]',
})
export class MoveEnterDirective implements OnDestroy, OnInit {
  readonly moveEnter = input<MovePreset | MoveKeyframes>('none');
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

  #player: AnimationControls | null = null;
  #played = false;
  #destroyed = false;

  ngOnInit(): void {
    warnOnChangeAfterPlay(this.#injector, 'moveEnter', this.moveEnter, () => this.#played);

    this.#stagger?.register(this.#host.nativeElement);

    Promise.resolve().then(() => {
      // Created and destroyed in one tick: nothing would ever cancel what starts here.
      if (this.#destroyed) return;

      const staggerDelay = this.#stagger?.getEnterDelay(this.#host.nativeElement) ?? 0;
      this.#played = true;

      const config = resolveMovementConfig(
        this.#defaults,
        {
          duration: this.moveDuration(),
          easing: this.moveEasing(),
          delay: (this.moveDelay() ?? 0) + staggerDelay,
          disabled: this.moveDisabled(),
        },
        prefersReducedMotion(this.#documentRef),
      );

      const frames = resolveMoveFrames(this.moveEnter(), 'enter');
      const skip = skipsEntrance(this.#defaults, this.#host.nativeElement);
      if (!skip && usesReducedFade(this.#defaults, this.#documentRef, this.moveDisabled())) {
        const host = this.#host.nativeElement;
        this.#player = playReducedFade(this.#engine, host, frames, 'enter', config.delay);
        registerEntrance(host, this.#player);
        return;
      }

      this.#player = this.#engine.play(this.#host.nativeElement, frames, {
        config: config,
        spring: this.moveSpring(),
        disabled: config.disabled || skip,
      });
      registerEntrance(this.#host.nativeElement, this.#player);
    });
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    this.#stagger?.unregister(this.#host.nativeElement);
    this.#player?.cancel();
  }
}
