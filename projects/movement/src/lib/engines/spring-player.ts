import { AnimationControls } from './animation-controls';
import { MoveKeyframes, MoveSpring } from '../presets/presets.types';
import { composeInterpolatedKeyframe, composeKeyframesWithBase } from './keyframe-composer';
import {
  SIMULATION_MAX_ITERATIONS,
  SIMULATION_SETTLED_THRESHOLD,
  SIMULATION_TICK_RATE,
} from '../constants';
import { BaseAnimationPlayer } from './base-player';
import { movementWarn } from '../dev-warn';
import { finiteOr, resolveSpringParams, SpringParams, stepSpring } from './spring-step';

const SPRING_PLAYER_DEFAULTS: SpringParams = { stiffness: 100, damping: 10, mass: 1 };

export class SpringPlayer extends BaseAnimationPlayer implements AnimationControls {
  /** Segment and progress of every generated frame, so an interruption can read the velocity. */
  readonly #track: { step: number; progress: number }[] = [];

  constructor(
    private readonly host: Element,
    private readonly frames: MoveKeyframes,
    userConfig: MoveSpring,
    private readonly delay: number,
    private readonly iterations = 1,
    onDone?: () => void,
  ) {
    super();

    if (typeof (host as HTMLElement).animate !== 'function') {
      this.resolveAndCleanup(onDone);
      return;
    }

    if (this.iterations !== 1) {
      movementWarn(
        'Spring animations with iterations !== 1 may produce visual glitches. ' +
          'Consider using WaapiPlayer (no spring) for loops.',
      );
    }

    const generatedKeyframes = this.#generateSpringKeyframes(
      frames,
      resolveSpringParams(userConfig, SPRING_PLAYER_DEFAULTS, 'moveSpring'),
      finiteOr(userConfig.velocity, 0),
      userConfig.restThreshold,
    );
    const keyframes = composeKeyframesWithBase(this.host, generatedKeyframes);

    if (keyframes.length === 0) {
      this.resolveAndCleanup(onDone);
      return;
    }

    // Default duration of the calculated simulation is bound to the arrays output.
    // We run it over that specific time frame, we know exactly the duration by counting ticks * tick duration.
    // Let's assume tick rate is 16.66ms (60fps simulation)
    const duration = keyframes.length * SIMULATION_TICK_RATE;

    const animation = (host as HTMLElement).animate(keyframes, {
      duration,
      delay: this.delay,
      fill: 'both',
      easing: 'linear', // Spring physics already has the easing baked into the frames
      iterations: this.iterations,
    });

    if (this.iterations === Infinity) {
      // Infinite loops never finish; consumer must call cancel() manually.
      this.attachAnimation(animation);
      return;
    }

    this.attachAnimation(animation, onDone);
  }

  #generateSpringKeyframes(
    frames: MoveKeyframes,
    params: SpringParams,
    initialVelocity: number,
    restThreshold: number | undefined,
  ): Keyframe[] {
    const threshold =
      restThreshold !== undefined && Number.isFinite(restThreshold) && restThreshold > 0
        ? restThreshold
        : undefined;
    let maxSteps = 0;
    for (const key in frames) {
      const arr = frames[key as keyof MoveKeyframes];
      if (Array.isArray(arr)) {
        maxSteps = Math.max(maxSteps, arr.length);
      }
    }

    if (maxSteps <= 1) return [];

    const keyframes: Keyframe[] = [];
    const dt = 1 / 60; // Simulate at 60fps (16.66ms per tick)

    // We will simulate segments between keyframes based on physics
    for (let step = 0; step < maxSteps - 1; step++) {
      const state = { position: 0, velocity: step === 0 ? initialVelocity : 0 };
      let isSettled = false;

      // Simulate the spring for this intermediate segment
      // Prevent infinite loops safely by bounding iterations
      let iterations = 0;
      const maxIterations = SIMULATION_MAX_ITERATIONS; // max 10 seconds per step

      while (!isSettled && iterations < maxIterations) {
        // The raw position: an underdamped spring goes past 1, and each channel decides in
        // `composeInterpolatedKeyframe` how far it may follow.
        keyframes.push(this.#composeFrame(frames, step, step + 1, state.position));
        this.#track.push({ step, progress: state.position });

        // Advance physics F = -k*x - c*v (solved exactly when one 60 fps step would be unstable).
        const displacement = state.position - 1;
        stepSpring(state, 1, params, dt);

        // An opted-in threshold compares the distance left and the movement per frame.
        isSettled =
          threshold === undefined
            ? Math.abs(displacement) < SIMULATION_SETTLED_THRESHOLD &&
              Math.abs(state.velocity) < SIMULATION_SETTLED_THRESHOLD
            : Math.abs(state.position - 1) < threshold && Math.abs(state.velocity * dt) < threshold;
        iterations++;
      }

      // Ensure the final state of the step is exactly 1
      keyframes.push(this.#composeFrame(frames, step, step + 1, 1));
      this.#track.push({ step, progress: 1 });
    }

    return keyframes;
  }

  /** Internal: units per second of one numeric channel at the current playback time. */
  channelVelocity(key: string): number {
    const values = this.frames[key] ?? (key.startsWith('scale') ? this.frames['scale'] : undefined);
    if (!values) return 0;
    const index = Math.floor((this.currentTime - this.delay) / SIMULATION_TICK_RATE);
    const a = this.#track[index];
    const b = this.#track[index + 1];
    if (!a || !b || a.step !== b.step) return 0;
    const from = Number(values[Math.min(a.step, values.length - 1)]);
    const to = Number(values[Math.min(a.step + 1, values.length - 1)]);
    const velocity = ((to - from) * (b.progress - a.progress) * 1000) / SIMULATION_TICK_RATE;
    return Number.isFinite(velocity) ? velocity : 0;
  }

  #composeFrame(frames: MoveKeyframes, i1: number, i2: number, p: number): Keyframe {
    return composeInterpolatedKeyframe(frames, i1, i2, p);
  }
}
