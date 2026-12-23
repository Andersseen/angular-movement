import {
  assertInInjectionContext,
  DestroyRef,
  effect,
  inject,
  Injector,
  linkedSignal,
  Signal,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { MoveSpring } from '../presets/presets.types';
import { movementWarn } from '../dev-warn';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import { CSS_NUMBER, isCssUnit } from '../engines/css-value';
import {
  finiteOr,
  resolveSpringParams,
  SpringParams,
  SpringState,
  stepSpring,
} from '../engines/spring-step';

/**
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export type MoveTransformValue = number | string;

/**
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export interface MoveTransformOptions {
  clamp?: boolean;
}

/**
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export interface MoveSpringValueConfig extends MoveSpring {
  initial?: number;
  precision?: number;
  restSpeed?: number;
  disabled?: boolean;
  /**
   * Injector to run the underlying `effect` in. Optional when `moveSpringValue` is called from a
   * valid injection context — a field initializer, a constructor, or inside
   * `runInInjectionContext` — the same convention `toSignal`/`toObservable` use: it is inferred
   * automatically via `inject(Injector)`. Pass this explicitly only when calling from outside one
   * (e.g. a plain function invoked later, or a different injector than the surrounding context).
   */
  injector?: Injector;
}

/**
 * The signal `moveSpringValue` returns: readable like any signal, with two ways to take it over —
 * what a gesture needs to grab a value, drag it and let it go.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export interface MoveSpringSignal extends Signal<number> {
  /** Sets the value now, with no velocity and no frames. A later source change springs from here. */
  jump(value: number): void;
  /** Sets the velocity, in units per second, and springs toward the current source value. */
  setVelocity(unitsPerSecond: number): void;
}

/**
 * Creates a writable signal meant to drive motion, to bind into animation inputs or derive with
 * `moveTransform`.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export function moveValue<T>(initial: T): WritableSignal<T> {
  return signal(initial);
}

/**
 * Derives a signal by mapping another signal's value from one range onto another (clamped by
 * default), like Framer Motion's `useTransform`.
 *
 * String outputs are CSS numbers with the same unit (`'.2rem'` → `'.8rem'`, `'-180deg'` → `'180deg'`);
 * other pairs switch at the midpoint. Throws when the ranges differ in length, when `inputRange` is not
 * finite and strictly ascending, or when a numeric output is not finite. While the source is `NaN`, the
 * last output is kept.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export function moveTransform(
  source: Signal<number>,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options?: MoveTransformOptions,
): Signal<number>;
/**
 * Derives a signal by mapping another signal's value from one range onto another (clamped by
 * default), like Framer Motion's `useTransform`.
 *
 * String outputs are CSS numbers with the same unit (`'.2rem'` → `'.8rem'`, `'-180deg'` → `'180deg'`);
 * other pairs switch at the midpoint. Throws when the ranges differ in length, when `inputRange` is not
 * finite and strictly ascending, or when a numeric output is not finite. While the source is `NaN`, the
 * last output is kept.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export function moveTransform(
  source: Signal<number>,
  inputRange: readonly number[],
  outputRange: readonly string[],
  options?: MoveTransformOptions,
): Signal<string>;
/**
 * Derives a signal by mapping another signal's value from one range onto another (clamped by
 * default), like Framer Motion's `useTransform`.
 *
 * String outputs are CSS numbers with the same unit (`'.2rem'` → `'.8rem'`, `'-180deg'` → `'180deg'`);
 * other pairs switch at the midpoint. Throws when the ranges differ in length, when `inputRange` is not
 * finite and strictly ascending, or when a numeric output is not finite. While the source is `NaN`, the
 * last output is kept.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export function moveTransform(
  source: Signal<number>,
  inputRange: readonly number[],
  outputRange: readonly MoveTransformValue[],
  options: MoveTransformOptions = {},
): Signal<MoveTransformValue> {
  validateRanges(inputRange, outputRange);

  const clamp = options.clamp ?? true;

  const map = (value: number): MoveTransformValue => {
    const segment = findSegment(value, inputRange);
    const inputStart = inputRange[segment];
    const inputEnd = inputRange[segment + 1];
    const progress = (value - inputStart) / (inputEnd - inputStart);
    const t = clamp ? clamp01(progress) : progress;

    return interpolateOutput(outputRange[segment], outputRange[segment + 1], t);
  };

  return linkedSignal<number, MoveTransformValue>({
    source,
    computation: (value, previous) => {
      // A clamped infinity is simply past the end of the range. Anything else non-finite has no
      // position on it, so the output holds, as `moveSpringValue` does.
      if (Number.isFinite(value) || (clamp && !Number.isNaN(value))) return map(value);
      warnNonFiniteInput(value);
      return previous?.value ?? outputRange[0];
    },
  }).asReadonly();
}

/**
 * Creates a signal that follows a source signal with spring physics, for values that should settle
 * instead of jump.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export function moveSpringValue(
  source: Signal<number>,
  config: MoveSpringValueConfig = {},
): MoveSpringSignal {
  if (!config.injector) {
    assertInInjectionContext(moveSpringValue);
  }

  const injector = config.injector ?? inject(Injector);
  const documentRef = injector.get(DOCUMENT, null, { optional: true });
  const globalConfig = injector.get(MOVEMENT_CONFIG, null, { optional: true });
  // One live MediaQueryList per value: `.matches` follows the preference without a listener, so a
  // spring in flight sees a change on its next frame and nothing is registered while idle.
  const reducedMotionQuery =
    typeof documentRef?.defaultView?.matchMedia === 'function'
      ? documentRef.defaultView.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  const reduced = () => reducedMotionQuery?.matches === true;

  const initial = config.initial ?? untracked(source);
  const value = signal(initial);
  // Position/velocity integrated off-signal; `value` mirrors `state.position` once per frame.
  const state: SpringState = {
    position: initial,
    velocity: finiteOr(config.velocity, 0),
  };
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let destroyed = false;

  const cancelRaf = () => {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastTime = null;
  };

  const settle = (target: number) => {
    state.position = target;
    state.velocity = 0;
    value.set(target);
  };

  /** Runs the spring from the current position and velocity toward `target`. */
  const start = (target: number) => {
    const params = resolveSpringParams(config, LIVE_SPRING_DEFAULTS, 'moveSpringValue');
    const precision = positiveOr(config.precision, 0.01, MIN_REST_THRESHOLD);
    const restSpeed = positiveOr(config.restSpeed, 0.01, MIN_REST_THRESHOLD);

    cancelRaf();

    // A non-finite target cannot be approached: hold the last finite value, run no frames, and
    // resume from it once the source is finite again.
    if (!Number.isFinite(target)) {
      warnNonFiniteTarget(target);
      state.velocity = 0;
      return;
    }

    if (
      config.disabled ||
      globalConfig?.disabled ||
      reduced() ||
      typeof requestAnimationFrame !== 'function' ||
      typeof cancelAnimationFrame !== 'function'
    ) {
      settle(target);
      return;
    }

    if (!Number.isFinite(state.position) || !Number.isFinite(state.velocity)) {
      settle(target);
      return;
    }

    if (Math.abs(target - state.position) <= precision && Math.abs(state.velocity) <= restSpeed) {
      settle(target);
      return;
    }

    const tick = (time: number) => {
      rafId = null;
      // Frames do not run in a hidden tab; the first one after resuming sees a long gap. Capping
      // the step continues the motion where it paused instead of jumping by the time away.
      const dt =
        lastTime === null
          ? 1 / 60
          : Math.min(MAX_FRAME_STEP, Math.max(0.001, (time - lastTime) / 1000));
      lastTime = time;

      if (reduced()) {
        lastTime = null;
        settle(target);
        return;
      }

      stepSpring(state, target, params, dt);

      if (
        !Number.isFinite(state.position) ||
        !Number.isFinite(state.velocity) ||
        (Math.abs(target - state.position) <= precision && Math.abs(state.velocity) <= restSpeed)
      ) {
        lastTime = null;
        settle(target);
        return;
      }

      value.set(state.position);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  };

  effect(
    (onCleanup) => {
      const target = source();
      untracked(() => start(target));
      onCleanup(cancelRaf);
    },
    { injector },
  );

  injector.get(DestroyRef, null, { optional: true })?.onDestroy(() => {
    destroyed = true;
    cancelRaf();
  });

  return Object.assign(value.asReadonly(), {
    jump(next: number): void {
      if (!Number.isFinite(next)) {
        warnNonFiniteTarget(next);
        return;
      }
      cancelRaf();
      settle(next);
    },
    setVelocity(unitsPerSecond: number): void {
      if (destroyed || !Number.isFinite(unitsPerSecond)) return;
      state.velocity = unitsPerSecond;
      untracked(() => start(source()));
    },
  });
}

const LIVE_SPRING_DEFAULTS: SpringParams = { stiffness: 170, damping: 26, mass: 1 };

/** Longest simulated step per frame, in seconds (see the hidden-tab note in `moveSpringValue`). */
const MAX_FRAME_STEP = 0.04;

/**
 * Smallest accepted `precision` / `restSpeed`. Below this a value can sit a floating-point unit
 * away from its target and keep scheduling frames that change nothing.
 */
const MIN_REST_THRESHOLD = 1e-6;

function positiveOr(value: number | undefined, fallback: number, min: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(min, value);
}

let warnedNonFiniteInput = false;

function warnNonFiniteInput(value: number): void {
  if (warnedNonFiniteInput) return;
  warnedNonFiniteInput = true;
  movementWarn(
    `moveTransform() received a non-finite source value (${value}). It keeps its last output until ` +
      'the source is finite again.',
  );
}

let warnedNonFinite = false;

function warnNonFiniteTarget(target: number): void {
  if (warnedNonFinite) return;
  warnedNonFinite = true;
  movementWarn(
    `moveSpringValue() received a non-finite source value (${target}). The spring holds its last ` +
      'finite value and resumes when the source is finite again.',
  );
}

function validateRanges(
  inputRange: readonly number[],
  outputRange: readonly MoveTransformValue[],
): void {
  if (inputRange.length !== outputRange.length || inputRange.length < 2) {
    throw new Error(
      'moveTransform requires matching input and output ranges with at least two values.',
    );
  }

  inputRange.forEach((value, index) => {
    if (!Number.isFinite(value)) {
      throw new Error(
        `moveTransform inputRange values must be finite numbers; index ${index} is ${value}.`,
      );
    }
    if (index > 0 && value <= inputRange[index - 1]) {
      throw new Error('moveTransform inputRange values must be in ascending order.');
    }
  });

  outputRange.forEach((value, index) => {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error(
        `moveTransform outputRange numbers must be finite; index ${index} is ${value}.`,
      );
    }
  });
}

function findSegment(value: number, inputRange: readonly number[]): number {
  const last = inputRange.length - 2;
  for (let i = 0; i < last; i += 1) {
    if (value <= inputRange[i + 1]) return i;
  }
  return last;
}

/**
 * A single interpolation strategy. Returns `undefined` when `from`/`to` don't fit its shape, so
 * `interpolateOutput` can fall through to the next one in order.
 */
type ValueInterpolator = (
  from: MoveTransformValue,
  to: MoveTransformValue,
  progress: number,
) => MoveTransformValue | undefined;

/** Plain numeric endpoints — the common case for `moveTransform`'s number-output overload. */
const numberInterpolator: ValueInterpolator = (from, to, progress) => {
  if (typeof from !== 'number' || typeof to !== 'number') return undefined;
  return from + (to - from) * progress;
};

/**
 * String endpoints that share the same trailing unit ("0px"→"100px", ".2rem"→".8rem", "-180deg"→
 * "180deg", ...) — the unit is captured, not enumerated, so any matching-unit pair interpolates.
 */
const numericUnitInterpolator: ValueInterpolator = (from, to, progress) => {
  const fromUnit = parseNumericUnit(from);
  const toUnit = parseNumericUnit(to);
  if (!fromUnit || !toUnit || fromUnit.unit.toLowerCase() !== toUnit.unit.toLowerCase()) {
    return undefined;
  }
  return `${fromUnit.value + (toUnit.value - fromUnit.value) * progress}${fromUnit.unit}`;
};

/**
 * Ordered strategies `interpolateOutput` tries in turn. `moveTransform` only understands numeric
 * values with compatible units — extending this list (e.g. a future color interpolator) is the
 * intended extension point rather than growing `interpolateOutput` into a conditional.
 */
const VALUE_INTERPOLATORS: readonly ValueInterpolator[] = [
  numberInterpolator,
  numericUnitInterpolator,
];

const warnedMismatchedPairs = new Set<string>();

/**
 * Mismatched units ("10px"→"2rem"), non-numeric strings ("red"→"blue"), and values with embedded
 * functions ("translateX(0px)"→"translateX(100px)") are all things `moveTransform` deliberately
 * does not attempt to interpolate — arbitrary CSS-string interpolation is out of scope. Warns once
 * per distinct pair (not per frame) so a caller relying on smooth output finds out why it snapped.
 */
function warnDiscreteFallback(from: MoveTransformValue, to: MoveTransformValue): void {
  const key = `${from}→${to}`;
  if (warnedMismatchedPairs.has(key)) return;
  warnedMismatchedPairs.add(key);
  movementWarn(
    `moveTransform() cannot smoothly interpolate "${from}" → "${to}" — moveTransform only ` +
      'interpolates numbers and numeric strings that share the same unit. Falling back to a ' +
      'discrete switch at the midpoint of the range.',
  );
}

function interpolateOutput(
  from: MoveTransformValue,
  to: MoveTransformValue,
  progress: number,
): MoveTransformValue {
  for (const interpolate of VALUE_INTERPOLATORS) {
    const result = interpolate(from, to, progress);
    if (result !== undefined) return result;
  }

  warnDiscreteFallback(from, to);
  return progress < 0.5 ? from : to;
}

/** A CSS number, then its unit, then optionally the rest of a longer value (`'1px solid'`). */
const NUMERIC_UNIT = new RegExp(`^(${CSS_NUMBER})([a-z]*|%)(\\s+\\S.*)?$`, 'i');

function parseNumericUnit(value: MoveTransformValue): { value: number; unit: string } | null {
  if (typeof value === 'number') return { value, unit: '' };

  const match = NUMERIC_UNIT.exec(value.trim());
  if (!match) return null;

  const [, number, unit, rest = ''] = match;
  const parsed = Number(number);
  // `10 px` is not a dimension in CSS, and `1e999px` overflows.
  if (!Number.isFinite(parsed) || (!unit && isCssUnit(rest.trim()))) return null;

  return { value: parsed, unit: unit + rest };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
