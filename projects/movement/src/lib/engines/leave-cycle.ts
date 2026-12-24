import { MoveKeyframes, MoveSpring, MoveTransitionConfig } from '../presets/presets.types';
import { MovementConfig } from '../tokens/movement.tokens';
import { AnimationControls } from './animation-controls';
import { AnimationEngine } from './animation-engine.service';
import { runningFrames } from './active-player-registry';
import {
  canRead,
  channels,
  Channels,
  continueFrames,
  lastValues,
  like,
  render,
  styleOf,
} from './continue-frames';
import { inlineStyleKeys } from './keyframe-composer';
import { playReducedFade } from './reduced-fade';

export interface LeaveOptions {
  config: MovementConfig;
  spring?: MoveSpring;
  transition?: MoveTransitionConfig;
  /** Play the reduced-motion fade instead. */
  fade?: boolean;
}

/**
 * Internal — not barrel-exported. One element's way out, and its way back when it is shown again
 * before it was removed (spec 031). Both start from what is on screen.
 */
export class LeaveCycle {
  readonly #engine: AnimationEngine;
  readonly #host: Element;

  #player: AnimationControls | null = null;
  #leaving = false;
  #frames: MoveKeyframes = {};
  #options: LeaveOptions | null = null;
  /** The inline styles from before the leave; `null` outside a cycle. */
  #inline: Record<string, string> | null = null;
  /** Where the entrance that the leave interrupted was going. */
  #targets: Channels = {};

  constructor(engine: AnimationEngine, host: Element) {
    this.#engine = engine;
    this.#host = host;
  }

  /** The way back, while it runs: whatever animates the element next has to take over from it. */
  get returning(): AnimationControls | null {
    return !this.#leaving && runningFrames(this.#player) ? this.#player : null;
  }

  /** @param entrance The element's own entrance, which the leave interrupts if it is running. */
  leave(
    entrance: AnimationControls | null | undefined,
    frames: MoveKeyframes,
    options: LeaveOptions,
  ): AnimationControls | null {
    const from = this.returning ?? entrance;
    const interrupted = runningFrames(from);
    const next = continueFrames(this.#host, from, frames);

    // Interrupting a return keeps what is known: the element was on its way to the same place.
    if (!this.#inline) this.#targets = interrupted ? lastValues(interrupted) : {};
    this.#inline ??= {};
    const style = styleOf(this.#host);
    const keys = [...Object.keys(next), ...(options.fade ? ['opacity'] : [])];
    for (const key of inlineStyleKeys(keys)) this.#inline[key] ??= style[key] ?? '';

    this.#leaving = true;
    this.#options = options;
    this.#player = this.#play(next, options, 'leave');
    this.#frames = runningFrames(this.#player) ?? next;
    return this.#player;
  }

  /**
   * The element stays after all: it goes back to where it was, with the timing it was leaving with.
   *
   * @param instant Motion was turned off meanwhile.
   */
  back(instant: boolean): AnimationControls | null {
    const player = this.#player;
    if (!player || !this.#leaving) return null;
    this.#leaving = false;

    if (!canRead(this.#host)) {
      this.cancel();
      return null;
    }

    const keys = Object.keys(this.#frames);
    const before = render(this.#host, keys);
    player.cancel();
    Object.assign(styleOf(this.#host), this.#inline);
    const after = render(this.#host, keys);
    const visible = channels(this.#host, keys, before, after);
    const resting = channels(this.#host, keys, after, after);

    const frames: MoveKeyframes = {};
    for (const key of keys) {
      const target = this.#targets[key] ?? resting[key];
      if (target !== undefined) frames[key] = [like(visible[key] ?? target, target), target];
    }

    const { config, spring, fade } = this.#options!;
    this.#player = instant
      ? this.#engine.play(this.#host, frames, { disabled: true, onDone: () => this.#settle() })
      : this.#play(frames, { config: { ...config, delay: 0 }, spring, fade }, 'other');
    return this.#player;
  }

  /** Stops where it is. A new state may then take the element somewhere else. */
  cancel(): void {
    this.#player?.cancel();
    this.#player = null;
    this.forget();
  }

  forget(): void {
    this.#leaving = false;
    this.#inline = null;
    this.#targets = {};
  }

  #play(
    frames: MoveKeyframes,
    { config, spring, transition, fade }: LeaveOptions,
    phase: 'leave' | 'other',
  ): AnimationControls | null {
    const onDone = phase === 'other' ? () => this.#settle() : undefined;
    if (fade) {
      return playReducedFade(this.#engine, this.#host, frames, phase, config.delay, onDone);
    }
    return this.#engine.play(this.#host, frames, {
      config: { ...config, disabled: false },
      spring,
      transition,
      disabled: false,
      onDone,
    });
  }

  /** Back at rest: the inline styles are the old ones, or what the entrance would have left. */
  #settle(): void {
    const kept = new Set(inlineStyleKeys(Object.keys(this.#targets)));
    for (const [key, value] of Object.entries(this.#inline ?? {})) {
      if (!kept.has(key)) styleOf(this.#host)[key] = value;
    }
    this.forget();
  }
}
