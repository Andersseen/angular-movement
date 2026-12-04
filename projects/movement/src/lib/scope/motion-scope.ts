import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  assertInInjectionContext,
  inject,
} from '@angular/core';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';
import { animateWithOptions } from '../engines/animate-with-options';
import { registerScopedClaim, releaseScopedChannels } from '../engines/active-player-registry';
import { composeElementKeyframes } from '../engines/keyframe-composer';
import { wasCancelled } from '../engines/was-cancelled';
import type { MoveAnimateOptions, MoveAnimationTarget } from '../engines/move-animator.service';
import { MoveKeyframes } from '../presets/presets.types';
import { MOVEMENT_CONFIG, MovementConfig } from '../tokens/movement.tokens';
import { prefersReducedMotion } from '../directives/move-animation.utils';
import type { MoveStaggerDirection } from '../directives/move-stagger.directive';
import { MoveTime, normalizeTime } from '../move-time';
import { movementWarn } from '../dev-warn';

/**
 * Why a run did not complete.
 *
 * - `superseded` — the same scope started a newer run.
 * - `cancelled` — `scope.cancel()` was called.
 * - `destroyed` — the owner of the scope was destroyed.
 * - `interrupted` — a step lost its target or its animation: a drag, `MoveAnimator.set()` /
 *   `clear()`, another scope writing the same property, an external `Animation.cancel()`, or a
 *   missing or detached element.
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export type MoveRunCancelReason = 'superseded' | 'cancelled' | 'destroyed' | 'interrupted';

/**
 * How one `MoveMotionScope.run()` ended. `motionSkipped` means the run completed logically but
 * nothing moved (reduced motion, `disabled`, or the server) — it is not a failure.
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export type MoveRunResult<T = void> =
  | { readonly status: 'completed'; readonly value: T; readonly motionSkipped: boolean }
  | { readonly status: 'cancelled'; readonly reason: MoveRunCancelReason }
  | { readonly status: 'failed'; readonly error: unknown };

/**
 * Options of one scoped step: `MoveAnimateOptions` without `onDone`, because code after the awaited
 * step is the completion callback and cannot run for a cancelled one.
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export type MoveStepOptions = Omit<MoveAnimateOptions, 'onDone'>;

/**
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export interface MoveStaggerOptions extends MoveStepOptions {
  /** Time between the start of one target and the next. Added to `delay`. */
  each: MoveTime;
  /** Which target starts first, in the order of the array passed in. Defaults to `'first'`. */
  from?: MoveStaggerDirection;
}

/**
 * The tools of one run. Every method throws (or rejects) once the run is cancelled, so no later
 * stage can start. Sequence with `await`, run in parallel with `Promise.all`, and nest by passing
 * this object to another async function.
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export interface MoveMotionContext {
  /** Aborts when the run is cancelled or fails. Pass it to `fetch()` and similar. */
  readonly signal: AbortSignal;
  /**
   * Animates one element and resolves when the animation finishes naturally (or immediately when
   * motion is skipped). Infinite animations are rejected: they would never complete.
   */
  animate(
    target: MoveAnimationTarget | null | undefined,
    keyframes: MoveKeyframes,
    options?: MoveStepOptions,
  ): Promise<void>;
  /** Animates each target with a growing delay and resolves when all of them have finished. */
  stagger(
    targets: readonly (MoveAnimationTarget | null | undefined)[],
    keyframes: MoveKeyframes,
    options: MoveStaggerOptions,
  ): Promise<void>;
  /**
   * A pause between visual stages. Skipped under reduced motion, `disabled` and on the server, so
   * do not use it for time the application needs (use `wait()` for that).
   */
  delay(time: MoveTime): Promise<void>;
  /**
   * Awaits application work and continues only while this run is still current. The work itself is
   * not cancelled (pass it `signal` for that); its late result is discarded. A rejection can be
   * caught to animate a failure; uncaught, the run is `failed`.
   */
  wait<T>(work: PromiseLike<T>): Promise<T>;
}

/**
 * A lifetime for coordinated motion, owned by whoever called {@link injectMotionScope}.
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export interface MoveMotionScope {
  /**
   * Cancels the current run, if any, and starts `body`. The returned promise never rejects, and
   * resolves as soon as the run is cancelled — even if `body` is still awaiting something else.
   * A completed run has no animation or delay left running, awaited by `body` or not.
   */
  run<T>(body: (motion: MoveMotionContext) => T | PromiseLike<T>): Promise<MoveRunResult<T>>;
  /** Cancels the current run's animations and delays. Safe to call at any time, repeatedly. */
  cancel(): void;
}

/** Thrown inside a run body to unwind it. Never escapes `run()`. */
class RunCancelled extends Error {
  override readonly name = 'AbortError';

  constructor(readonly reason: MoveRunCancelReason) {
    super(`Motion run cancelled: ${reason}`);
  }
}

interface Environment {
  readonly engine: AnimationEngine;
  readonly documentRef: Document;
  readonly defaults: MovementConfig;
  readonly isBrowser: boolean;
}

const noop = (): void => undefined;

class MotionRun implements MoveMotionContext {
  readonly #abort = new AbortController();
  readonly #players = new Set<AnimationControls>();
  readonly #steps = new Set<Promise<unknown>>();
  #requested = 0;
  #animated = 0;

  constructor(private readonly env: Environment) {}

  get signal(): AbortSignal {
    return this.#abort.signal;
  }

  /** Idempotent: only the first reason counts. */
  cancel(reason: MoveRunCancelReason): void {
    this.#end(new RunCancelled(reason));
  }

  #end(why: unknown): void {
    if (this.signal.aborted) return;
    this.#abort.abort(why);
    for (const player of this.#players) player.cancel();
    this.#players.clear();
  }

  animate(
    target: MoveAnimationTarget | null | undefined,
    keyframes: MoveKeyframes,
    options: MoveStepOptions = {},
  ): Promise<void> {
    return this.#track(this.#animate(target, keyframes, options));
  }

  stagger(
    targets: readonly (MoveAnimationTarget | null | undefined)[],
    keyframes: MoveKeyframes,
    options: MoveStaggerOptions,
  ): Promise<void> {
    const { each, from = 'first', ...step } = options;
    const interval = Math.max(0, normalizeTime('stagger each', each) ?? 0);
    const base = normalizeTime('delay', step.delay) ?? this.env.defaults.delay;
    const centre = (targets.length - 1) / 2;
    const position = (index: number): number => {
      if (from === 'last') return targets.length - 1 - index;
      return from === 'center' ? Math.abs(index - centre) : index;
    };

    const all = Promise.all(
      targets.map((target, index) =>
        this.animate(target, keyframes, { ...step, delay: base + position(index) * interval }),
      ),
    ).then(noop);
    return this.#track(all);
  }

  delay(time: MoveTime): Promise<void> {
    return this.#track(this.#delay(time));
  }

  wait<T>(work: PromiseLike<T>): Promise<T> {
    // A rejected application promise does not end the run: the body may catch it and animate the
    // failure. Uncaught, it rejects the body and the run fails like any other error.
    return this.#track(this.#whileCurrent(Promise.resolve(work)), false);
  }

  /** Runs `body`, then waits for the steps it started but did not await. */
  async execute<T>(
    body: (motion: MoveMotionContext) => T | PromiseLike<T>,
  ): Promise<MoveRunResult<T>> {
    try {
      this.signal.throwIfAborted();
      const value = await this.#whileCurrent(Promise.resolve(body(this)));
      while (this.#steps.size > 0) {
        await this.#whileCurrent(Promise.all(this.#steps));
      }
      this.signal.throwIfAborted();
      return {
        status: 'completed',
        value,
        motionSkipped: this.#requested > 0 && this.#animated === 0,
      };
    } catch (error) {
      // The abort reason wins: after a cancellation, whatever the body threw is a consequence.
      const cause: unknown = this.signal.aborted ? this.signal.reason : error;
      if (cause instanceof RunCancelled) return { status: 'cancelled', reason: cause.reason };

      this.#end(cause);
      movementWarn(`Motion run failed: ${String(cause)}`);
      return { status: 'failed', error: cause };
    }
  }

  /** Keeps `step` in the completion barrier and marks its rejection handled. */
  #track<T>(step: Promise<T>, failureEndsRun = true): Promise<T> {
    this.#steps.add(step);
    step.then(
      () => this.#steps.delete(step),
      (error: unknown) => {
        this.#steps.delete(step);
        // A motion step that fails ends the run, which cancels its siblings.
        if (failureEndsRun) this.#end(error);
      },
    );
    return step;
  }

  async #animate(
    target: MoveAnimationTarget | null | undefined,
    keyframes: MoveKeyframes,
    options: MoveStepOptions,
  ): Promise<void> {
    this.signal.throwIfAborted();
    const { engine, documentRef, defaults, isBrowser } = this.env;

    if (isInfinite(options, defaults)) {
      throw new Error(
        '[Movement] A scoped step cannot be infinite: the run would never complete. ' +
          'Use moveLoop or MoveAnimator for looping motion.',
      );
    }

    this.#requested += 1;
    // The server renders the application's state; there is nothing to move or to wait for.
    if (!isBrowser) return;

    const element = target instanceof ElementRef ? target.nativeElement : target;
    if (!element?.isConnected) {
      movementWarn('A scoped step had no connected target, so its run was cancelled.');
      throw new RunCancelled('interrupted');
    }

    const channels = channelsOf(element, keyframes, options.pseudoElement);
    releaseScopedChannels(element, channels);

    const player = animateWithOptions(engine, documentRef, defaults, element, keyframes, options);
    if (!player) return;

    this.#animated += 1;
    this.#players.add(player);
    registerScopedClaim(element, channels, player);
    await player.finished;
    this.#players.delete(player);

    this.signal.throwIfAborted();
    if (wasCancelled(player) || !element.isConnected) throw new RunCancelled('interrupted');
  }

  async #delay(time: MoveTime): Promise<void> {
    this.signal.throwIfAborted();
    const ms = normalizeTime('delay', time) ?? 0;
    const { documentRef, defaults, isBrowser } = this.env;
    if (!isBrowser || defaults.disabled || ms <= 0 || prefersReducedMotion(documentRef)) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await this.#whileCurrent(new Promise<void>((resolve) => (timer = setTimeout(resolve, ms))));
    } finally {
      clearTimeout(timer);
    }
  }

  /** Settles with `work`, or rejects as soon as the run ends. */
  #whileCurrent<T>(work: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const onAbort = (): void => reject(this.signal.reason);
      if (this.signal.aborted) onAbort();
      else this.signal.addEventListener('abort', onAbort, { once: true });

      work.then(
        (value) => {
          this.signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error: unknown) => {
          this.signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });
  }
}

/** The CSS properties a step writes, which is what two animations can fight over. */
function channelsOf(element: Element, keyframes: MoveKeyframes, pseudoElement?: string): string[] {
  const written = new Set<string>();
  for (const frame of composeElementKeyframes(element, keyframes)) {
    for (const property of Object.keys(frame)) {
      if (property !== 'offset' && property !== 'easing') written.add(property);
    }
  }
  return [...written].map((property) =>
    pseudoElement ? `${pseudoElement} ${property}` : property,
  );
}

function isInfinite(options: MoveStepOptions, defaults: MovementConfig): boolean {
  const iterations =
    (options.transition?.repeat as number | undefined) ?? options.iterations ?? defaults.iterations;
  return iterations === Infinity;
}

/**
 * Creates a motion scope owned by the calling component, directive or service: destroying the owner
 * cancels the scope. Call it in an injection context, like `inject()`. One scope runs one operation
 * at a time; create two scopes for two independent workflows.
 *
 * ```ts
 * readonly #motion = injectMotionScope();
 *
 * async close() {
 *   const result = await this.#motion.run(async (m) => {
 *     await m.animate(this.panel(), { opacity: [1, 0] }, { duration: '160ms' });
 *   });
 *   if (result.status === 'completed') this.open.set(false);
 * }
 * ```
 *
 * Experimental API — may change between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export function injectMotionScope(): MoveMotionScope {
  assertInInjectionContext(injectMotionScope);

  const env: Environment = {
    engine: inject(AnimationEngine),
    documentRef: inject(DOCUMENT),
    defaults: inject(MOVEMENT_CONFIG),
    isBrowser: isPlatformBrowser(inject(PLATFORM_ID)),
  };
  let current: MotionRun | null = null;
  let destroyed = false;

  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    current?.cancel('destroyed');
    current = null;
  });

  return {
    async run(body) {
      if (destroyed) return { status: 'cancelled', reason: 'destroyed' };

      const run = new MotionRun(env);
      const previous = current;
      // Current before the old one is torn down, so a re-entrant `run()` supersedes this one.
      current = run;
      previous?.cancel('superseded');

      const result = await run.execute(body);
      if (current === run) current = null;
      return result;
    },
    cancel() {
      current?.cancel('cancelled');
    },
  };
}
