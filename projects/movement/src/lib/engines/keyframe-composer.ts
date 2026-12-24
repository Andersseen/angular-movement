import { MoveKeyframes } from '../presets/presets.types';
import { movementWarn } from '../dev-warn';
import { DEFAULT_PERSPECTIVE } from '../constants';
import {
  formatTransform,
  formatTranslate,
  readTransformState,
  TransformState,
} from './transform-state';
import { interpolateCssValue, splitTopLevel, toAngle, toFactor, toLength } from './css-value';

export interface ComposedKeyframe extends Keyframe {
  opacity?: number;
  translate?: string;
  scale?: string;
  rotate?: string;
  filter?: string;
  transform?: string;
}

function getValAt(
  arr: readonly (number | string)[] | undefined,
  index: number,
): number | string | undefined {
  if (!arr || arr.length === 0) return undefined;
  return arr[Math.min(index, arr.length - 1)];
}

function getInterpolated(
  arr: readonly (number | string)[] | undefined,
  i1: number,
  i2: number,
  p: number,
  key: string,
): number | string | undefined {
  if (!arr || arr.length === 0) return undefined;
  const v1 = arr[Math.min(i1, arr.length - 1)];
  const v2 = arr[Math.min(i2, arr.length - 1)];
  // `p` leaves [0, 1] when a spring overshoots. Only channels with no hard range may follow it.
  if (UNBOUNDED_KEYS.has(key)) return interpolateCssValue(v1, v2, p, key);
  if (NON_NEGATIVE_KEYS.has(key)) {
    const value = interpolateCssValue(v1, v2, p, key);
    // Only an overshoot is floored: an authored negative (`scaleX: [1, -1]` flips) is kept.
    return isNegative(v1) || isNegative(v2) ? value : floorAtZero(value);
  }
  const bounded = Math.min(Math.max(p, 0), 1);
  if (key === 'opacity') return interpolateCssValue(v1, v2, bounded, key);
  // Arbitrary passthrough properties have no unit contract: strings switch at the end.
  if (typeof v1 === 'string' || typeof v2 === 'string') {
    return bounded >= 1 ? v2 : v1;
  }
  return v1 + (v2 - v1) * bounded;
}

const isNegative = (value: number | string): boolean => String(value).trim().startsWith('-');

/**
 * Overshooting zero would mirror a scaled element or produce an invalid blur. A `calc()` result
 * needs nothing: CSS clamps it to the property's valid range.
 */
function floorAtZero(value: number | string): number | string {
  return isNegative(value) ? 0 : value;
}

const UNBOUNDED_KEYS = new Set(['x', 'y', 'rotate', 'rotateX', 'rotateY']);
const NON_NEGATIVE_KEYS = new Set(['scale', 'scaleX', 'scaleY', 'blur']);
/** Every key the composer turns into a style itself; the rest pass through to WAAPI. */
const KNOWN_KEYS = new Set([...UNBOUNDED_KEYS, ...NON_NEGATIVE_KEYS, 'opacity']);

/** `45` → `45deg`; a CSS expression is already an angle. */
const degrees = (angle: number | string): string =>
  typeof angle === 'number' ? `${angle}deg` : angle;

function buildKeyframe(
  frames: MoveKeyframes,
  getVal: (
    arr: readonly (number | string)[] | undefined,
    key: string,
  ) => number | string | undefined,
): ComposedKeyframe {
  const keyframe: ComposedKeyframe = {};
  const read = (key: string) => getVal(frames[key], key);

  const opacity = read('opacity');
  if (opacity !== undefined) {
    const resolved = toFactor(opacity, 'opacity');
    // `Keyframe.opacity` is typed as a number; a CSS expression is passed through as is.
    keyframe.opacity = resolved as number;
  }

  const x = read('x');
  const y = read('y');
  if (x !== undefined || y !== undefined) {
    keyframe.translate = `${toLength(x ?? 0, 'x')} ${toLength(y ?? 0, 'y')}`;
  }

  const scale = read('scale');
  if (scale !== undefined) {
    keyframe.scale = `${toFactor(scale, 'scale')}`;
  } else {
    const scaleX = read('scaleX');
    const scaleY = read('scaleY');
    if (scaleX !== undefined || scaleY !== undefined) {
      keyframe.scale = `${toFactor(scaleX ?? 1, 'scaleX')} ${toFactor(scaleY ?? 1, 'scaleY')}`;
    }
  }

  const rotate = read('rotate');
  if (rotate !== undefined) {
    keyframe.rotate = degrees(toAngle(rotate, 'rotate'));
  }

  const blur = read('blur');
  if (blur !== undefined) {
    keyframe.filter = `blur(${toLength(blur, 'blur', false)})`;
  }

  const rotateX = read('rotateX');
  const rotateY = read('rotateY');
  if (rotateX !== undefined || rotateY !== undefined) {
    const rx = degrees(toAngle(rotateX ?? 0, 'rotateX'));
    const ry = degrees(toAngle(rotateY ?? 0, 'rotateY'));
    keyframe.transform = `perspective(${DEFAULT_PERSPECTIVE}) rotateX(${rx}) rotateY(${ry})`;
  }

  // Passthrough arbitrary properties for WAAPI (e.g. strokeDashoffset)
  for (const key in frames) {
    if (KNOWN_KEYS.has(key)) continue;
    const arr = frames[key];
    const val = getVal(arr, key);
    if (val !== undefined) {
      (keyframe as Record<string, unknown>)[key] = val;
    }
  }

  return keyframe;
}

export function composeKeyframeAt(frames: MoveKeyframes, index: number): ComposedKeyframe {
  return buildKeyframe(frames, (arr) => getValAt(arr, index));
}

export function composeInterpolatedKeyframe(
  frames: MoveKeyframes,
  i1: number,
  i2: number,
  p: number,
): ComposedKeyframe {
  return buildKeyframe(frames, (arr, key) => getInterpolated(arr, i1, i2, p, key));
}

export function composeInitialStyle(frames: MoveKeyframes): ComposedKeyframe {
  return buildKeyframe(frames, (arr) => (arr && arr.length > 0 ? arr[0] : undefined));
}

export function composeFinalStyle(frames: MoveKeyframes): ComposedKeyframe {
  return buildKeyframe(frames, (arr) => (arr && arr.length > 0 ? arr[arr.length - 1] : undefined));
}

const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback;

/** Adds one translate component: px stays arithmetic, every other unit is kept as CSS. */
function addTranslate(state: TransformState, axis: 'x' | 'y', value: string): void {
  const key = axis === 'x' ? 'translateX' : 'translateY';
  const css = axis === 'x' ? 'translateXCss' : 'translateYCss';
  const px = /^([+-]?[\d.]+(?:e[+-]?\d+)?)px$/i.exec(value);
  if (px) {
    state[key] += Number(px[1]);
    return;
  }
  const base = state[css];
  state[css] = base ? `calc(${base} + ${value})` : value;
}

/**
 * Converts a composed keyframe into a single `transform` string.
 * Used when composing on top of an existing base transform.
 */
function keyframeToTransform(keyframe: ComposedKeyframe, base: TransformState): string {
  const state: TransformState = { ...base };
  const explicitTransform = keyframe.transform;
  const hasExplicit3d = explicitTransform !== undefined;

  if (keyframe.translate) {
    const [tx = '0px', ty = '0px'] = splitTopLevel(keyframe.translate, ' ');
    addTranslate(state, 'x', tx);
    addTranslate(state, 'y', ty);
  }

  if (keyframe.scale) {
    // A `var()` / `calc()` factor cannot be multiplied into a numeric base here; it is ignored in
    // composition rather than turned into `NaN`.
    const parts = splitTopLevel(keyframe.scale, ' ').map((p) => {
      const n = Number(p);
      return Number.isFinite(n) ? n : 1;
    });
    const sx = parts[0] ?? 1;
    const sy = parts[1] ?? sx;
    state.scaleX *= sx;
    state.scaleY *= sy;
  }

  if (keyframe.rotate) {
    state.rotate += finiteOr(parseFloat(keyframe.rotate), 0);
  }

  if (hasExplicit3d) {
    // rotateX/Y are already expressed as a transform string; parse and add.
    const rxMatch = /rotateX\(([^)]+)\)/.exec(explicitTransform);
    const ryMatch = /rotateY\(([^)]+)\)/.exec(explicitTransform);
    if (rxMatch) state.rotateX += finiteOr(parseFloat(rxMatch[1]), 0);
    if (ryMatch) state.rotateY += finiteOr(parseFloat(ryMatch[1]), 0);
  }

  // When the keyframe defines 3d rotation, always emit perspective and the
  // rotation functions so every keyframe has the same transform structure.
  // This avoids WAAPI mismatch errors when animating from/to zero values.
  if (hasExplicit3d) {
    const parts: string[] = [`perspective(1200px)`];
    const translate = formatTranslate(state);
    if (translate) parts.push(translate);
    if (state.rotate !== 0) parts.push(`rotate(${state.rotate}deg)`);
    parts.push(`rotateX(${state.rotateX}deg)`);
    parts.push(`rotateY(${state.rotateY}deg)`);
    if (state.scaleX !== 1 || state.scaleY !== 1) {
      parts.push(
        state.scaleX === state.scaleY
          ? `scale(${state.scaleX})`
          : `scale(${state.scaleX}, ${state.scaleY})`,
      );
    }
    return parts.join(' ');
  }

  return formatTransform(state);
}

/**
 * True when a keyframe drives any transform channel. An animation that only changes opacity,
 * filter or a passthrough property must not emit a `transform` at all: a constant `transform`
 * keyframe pins the property for the animation's whole life and commits whatever stale value it
 * captured on finish, overriding a concurrent animation that is genuinely moving the element.
 */
function hasTransformChannel(kf: ComposedKeyframe): boolean {
  return !!(kf.translate || kf.scale || kf.rotate || kf.transform);
}

function hasTransformConflict(frames: MoveKeyframes, keyframes: ComposedKeyframe[]): boolean {
  const hasAtomic =
    frames.x || frames.y || frames.scale || frames.scaleX || frames.scaleY || frames.rotate;
  const hasTransform = frames.rotateX || frames.rotateY || keyframes.some((kf) => kf.transform);
  return !!(hasAtomic && hasTransform);
}

function shouldComposeWithBase(
  el: Element,
  frames: MoveKeyframes,
  keyframes: ComposedKeyframe[],
): boolean {
  const inlineTransform = (el as HTMLElement).style.transform;
  if (inlineTransform && inlineTransform !== 'none') return true;
  return hasTransformConflict(frames, keyframes);
}

/**
 * Composes already-built keyframes on top of an element's base transform.
 * Used by SpringPlayer which generates keyframes through interpolation.
 */
export function composeKeyframesWithBase(el: Element, keyframes: ComposedKeyframe[]): Keyframe[] {
  if (keyframes.length === 0) return [];

  const inlineTransform = (el as HTMLElement).style.transform;
  const hasTransform = keyframes.some((kf) => kf.transform);
  const hasAtomic = keyframes.some((kf) => kf.translate || kf.scale || kf.rotate);

  if (!keyframes.some(hasTransformChannel)) return keyframes as Keyframe[];

  if (!((inlineTransform && inlineTransform !== 'none') || (hasAtomic && hasTransform))) {
    return keyframes as Keyframe[];
  }

  const base = readTransformState(el);

  return keyframes.map((kf) => {
    const result: Keyframe = {};

    if (kf.opacity !== undefined) (result as Record<string, unknown>)['opacity'] = kf.opacity;
    if (kf.filter !== undefined) (result as Record<string, unknown>)['filter'] = kf.filter;
    (result as Record<string, unknown>)['transform'] = keyframeToTransform(kf, base);

    for (const key in kf) {
      if (['opacity', 'translate', 'scale', 'rotate', 'transform', 'filter'].includes(key))
        continue;
      const val = (kf as Record<string, unknown>)[key];
      if (val !== undefined) {
        (result as Record<string, unknown>)[key] = val;
      }
    }

    return result;
  });
}

/**
 * Generates WAAPI-compatible keyframes for a specific element.
 * If the element already has an inline `transform`, or if the frames mix
 * atomic transform properties with 3D rotation, all transform-related values
 * are composed into a single `transform` string so they do not fight with the
 * element's existing transform state.
 */
export function composeElementKeyframes(el: Element, frames: MoveKeyframes): Keyframe[] {
  let maxLength = 0;
  for (const key in frames) {
    const arr = frames[key as keyof MoveKeyframes];
    if (Array.isArray(arr)) {
      maxLength = Math.max(maxLength, arr.length);
    }
  }

  if (maxLength === 0) return [];

  const keyframes: ComposedKeyframe[] = [];
  for (let i = 0; i < maxLength; i++) {
    keyframes.push(composeKeyframeAt(frames, i));
  }

  const useComposedTransform =
    keyframes.some(hasTransformChannel) && shouldComposeWithBase(el, frames, keyframes);
  const base = useComposedTransform ? readTransformState(el) : null;

  return keyframes.map((kf) => {
    if (!useComposedTransform) return kf as Keyframe;

    const result: Keyframe = {};

    if (kf.opacity !== undefined) (result as Record<string, unknown>)['opacity'] = kf.opacity;
    if (kf.filter !== undefined) (result as Record<string, unknown>)['filter'] = kf.filter;
    (result as Record<string, unknown>)['transform'] = keyframeToTransform(kf, base!);

    // Passthrough arbitrary non-transform properties.
    for (const key in kf) {
      if (['opacity', 'translate', 'scale', 'rotate', 'transform', 'filter'].includes(key))
        continue;
      const val = (kf as Record<string, unknown>)[key];
      if (val !== undefined) {
        (result as Record<string, unknown>)[key] = val;
      }
    }

    return result;
  });
}

const KNOWN_STYLE_KEYS = new Set([
  'opacity',
  'translate',
  'scale',
  'rotate',
  'transform',
  'filter',
]);

const FRAME_TO_STYLE_KEYS: Record<string, readonly string[]> = {
  opacity: ['opacity'],
  x: ['translate'],
  y: ['translate'],
  scale: ['scale'],
  scaleX: ['scale'],
  scaleY: ['scale'],
  rotate: ['rotate'],
  rotateX: ['transform'],
  rotateY: ['transform'],
  blur: ['filter'],
};

/** Every inline style an animation of these keys can leave behind. */
export function inlineStyleKeys(keys: readonly string[]): string[] {
  return keys.flatMap((key) => {
    if (key === 'pathLength' || key === 'pathOffset')
      return ['strokeDasharray', 'strokeDashoffset'];
    // Over an inline `transform` the individual properties are written into it.
    if (TRANSFORM_STYLE_KEYS.has(FRAME_TO_STYLE_KEYS[key]?.[0])) {
      return [...FRAME_TO_STYLE_KEYS[key], 'transform'];
    }
    return FRAME_TO_STYLE_KEYS[key] ?? [key];
  });
}

const TRANSFORM_STYLE_KEYS = new Set(['translate', 'scale', 'rotate', 'transform']);

export function applyComposedStyle(el: Element, style: ComposedKeyframe): void {
  const styledEl = el as HTMLElement;
  if (style.opacity !== undefined) styledEl.style.opacity = `${style.opacity}`;
  if (style.translate !== undefined) styledEl.style.translate = style.translate;
  if (style.scale !== undefined) styledEl.style.scale = style.scale;
  if (style.rotate !== undefined) styledEl.style.rotate = style.rotate;
  if (style.transform !== undefined) styledEl.style.transform = style.transform;
  if (style.filter !== undefined) styledEl.style.filter = style.filter;

  // Passthrough arbitrary properties (e.g. strokeDashoffset)
  for (const key in style) {
    if (KNOWN_STYLE_KEYS.has(key)) continue;
    const val = (style as Record<string, unknown>)[key];
    if (val !== undefined) {
      (styledEl.style as unknown as Record<string, string>)[key] = String(val);
    }
  }
}

export function clearComposedStyle(el: Element, extraKeys?: readonly string[]): void {
  const styledEl = el as HTMLElement;

  if (!extraKeys) {
    styledEl.style.opacity = '';
    styledEl.style.translate = '';
    styledEl.style.scale = '';
    styledEl.style.rotate = '';
    styledEl.style.transform = '';
    styledEl.style.filter = '';
    return;
  }

  const styleKeys = new Set(extraKeys.flatMap((key) => FRAME_TO_STYLE_KEYS[key] ?? [key]));

  for (const key of styleKeys) {
    if (key === 'opacity') styledEl.style.opacity = '';
    else if (key === 'translate') styledEl.style.translate = '';
    else if (key === 'scale') styledEl.style.scale = '';
    else if (key === 'rotate') styledEl.style.rotate = '';
    else if (key === 'transform') styledEl.style.transform = '';
    else if (key === 'filter') styledEl.style.filter = '';
    else {
      (styledEl.style as unknown as Record<string, string>)[key] = '';
    }
  }
}

/**
 * Stamps explicit offsets onto composed keyframes.
 *
 * Without this, WAAPI spaces keyframes evenly, so `{ x: [0, 100, 0] }` sweeps out and back at a
 * constant rate and can never dwell. Returns `null` — and warns — when the offsets do not describe
 * a usable timeline, so the caller can fall back to even spacing instead of throwing.
 */
export function applyKeyframeTimes(
  keyframes: Keyframe[],
  times: readonly number[],
): Keyframe[] | null {
  if (keyframes.length === 0) return null;

  if (times.length !== keyframes.length) {
    movementWarn(
      `transition.times must have one entry per keyframe (got ${times.length} for ` +
        `${keyframes.length} keyframes). Falling back to even spacing.`,
    );
    return null;
  }

  for (let i = 0; i < times.length; i += 1) {
    if (times[i] < 0 || times[i] > 1) {
      movementWarn(
        'transition.times values must be between 0 and 1. Falling back to even spacing.',
      );
      return null;
    }
    if (i > 0 && times[i] < times[i - 1]) {
      movementWarn('transition.times values must be ascending. Falling back to even spacing.');
      return null;
    }
  }

  return keyframes.map((keyframe, index) => ({ ...keyframe, offset: times[index] }));
}
