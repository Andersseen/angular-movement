import { MoveKeyframes } from '../presets/presets.types';
import { AnimationControls } from './animation-controls';
import { runningFrames } from './active-player-registry';
import { splitTopLevel } from './css-value';
import { DEFAULT_PERSPECTIVE } from '../constants';

/**
 * Internal — not barrel-exported. Interrupting an animation without a jump (spec 031): the value
 * each channel shows becomes the first keyframe of what replaces it.
 *
 * Unlike `animateToState`, only the interrupted player is cancelled and only its own channels are
 * read, so two directives animating different channels of one element keep composing.
 */

export type Value = number | string;
export type Channels = Record<string, Value>;

const ATOMIC_KEYS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate'];

export interface Rendered {
  /** The individual `translate`, `scale` and `rotate` properties. */
  own: Channels;
  /** The same channels as decomposed from the `transform` property. */
  matrix: Record<string, number>;
  other: Channels;
}

/**
 * Cancels `player` and returns `frames` starting from what it was showing. A channel the new frames
 * do not name finishes its way to where the interrupted animation was taking it. Without a running
 * `player` the frames come back untouched.
 *
 * @param rest Go straight to the last value of each channel instead of through the ones between.
 */
export function continueFrames(
  host: Element,
  player: AnimationControls | null | undefined,
  frames: MoveKeyframes,
  rest = false,
): MoveKeyframes {
  const interrupted = canRead(host) ? runningFrames(player) : undefined;
  if (!interrupted) {
    player?.cancel();
    return frames;
  }

  const destination: MoveKeyframes = { ...frames };
  for (const [key, values] of Object.entries(lastValues(interrupted))) {
    if (key in destination) continue;
    if (key === 'scale' && (frames.scaleX || frames.scaleY)) {
      // `scale` would win over the axis the new frames name, so only the other axis continues.
      destination[frames.scaleX ? 'scaleY' : 'scaleX'] ??= [values];
    } else if (!((key === 'scaleX' || key === 'scaleY') && frames.scale)) {
      destination[key] = [values];
    }
  }

  const keys = Object.keys(destination);
  const before = render(host, keys);
  player!.cancel();
  const visible = channels(host, keys, before, render(host, keys));

  const result: MoveKeyframes = {};
  for (const key of keys) {
    const values = destination[key];
    if (!values?.length) continue;
    const next = rest || values.length === 1 ? [values[values.length - 1]] : values.slice(1);
    result[key] = [like(visible[key] ?? values[0], next[0]), ...next];
  }
  return result;
}

export const styleOf = (host: Element) =>
  (host as HTMLElement).style as unknown as Record<string, string>;

/** Without a computed matrix (server, test environments) there is nothing to continue from. */
export function canRead(host: Element): boolean {
  return typeof host.ownerDocument?.defaultView?.DOMMatrix === 'function';
}

export function lastValues(frames: MoveKeyframes): Channels {
  const result: Channels = {};
  for (const [key, values] of Object.entries(frames)) {
    if (values?.length) result[key] = values[values.length - 1];
  }
  return result;
}

/** Springs only interpolate a passthrough property between two numbers. */
export function like(value: Value, target: Value): Value {
  const number = typeof target === 'number' && /^(-?[\d.]+(?:e-?\d+)?)(?:px)?$/.exec(`${value}`);
  return number ? Number(number[1]) : value;
}

export function render(host: Element, keys: readonly string[]): Rendered {
  const view = host.ownerDocument.defaultView!;
  const css = view.getComputedStyle(host);
  const parts = (value: string) => (value && value !== 'none' ? splitTopLevel(value, ' ') : []);
  const { offsetWidth = 0, offsetHeight = 0 } = host as HTMLElement;

  const [x, y] = parts(css.translate);
  const [scaleX = '1', scaleY = scaleX] = parts(css.scale);
  const own = {
    x: length(x, offsetWidth),
    y: length(y, offsetHeight),
    scaleX: Number(scaleX),
    scaleY: Number(scaleY),
    rotate: parseFloat(parts(css.rotate).pop() ?? '0'),
  };

  const [dash, total] = css.strokeDasharray?.match(/[\d.]+/g)?.map(Number) ?? [];
  const other: Channels = {
    opacity: Number(css.opacity),
    blur: parseFloat(/blur\(([^)]+)\)/.exec(css.filter)?.[1] ?? '0'),
  };
  if (total) {
    other['pathLength'] = dash / total;
    other['pathOffset'] = -parseFloat(css.strokeDashoffset) / total;
  }
  for (const key of keys) {
    if (key in other) continue;
    const value = key.startsWith('--')
      ? css.getPropertyValue(key).trim()
      : (css as unknown as Record<string, string | undefined>)[key];
    if (value) other[key] = value;
  }

  return { own, matrix: decompose(new view.DOMMatrix(css.transform)), other };
}

/** Px of a computed `translate` component: a length, a percentage or a `calc()` sum of both. */
function length(value: string | undefined, basis: number): number {
  let sum = 0;
  for (const [, sign, amount, unit] of (value ?? '').matchAll(
    /([+-]?) ?([\d.]+(?:e-?\d+)?)(px|%)/g,
  ))
    sum += (sign === '-' ? -1 : 1) * Number(amount) * (unit === '%' ? basis / 100 : 1);
  return sum;
}

/** Undoes the canonical `perspective translate rotate rotateX rotateY scale` composition. */
function decompose(matrix: DOMMatrix): Record<string, number> {
  let m = matrix;
  if (!m.is2D) {
    const perspective = new (m.constructor as typeof DOMMatrix)();
    perspective.m34 = -1 / parseFloat(DEFAULT_PERSPECTIVE);
    m = perspective.inverse().multiply(m);
  }
  const scaleX = Math.hypot(m.m11, m.m12, m.m13);
  const scaleY = Math.hypot(m.m21, m.m22, m.m23);
  const base = { x: m.m41, y: m.m42, scaleX, scaleY };
  if (m.is2D) return { ...base, rotate: degrees(m.m12, m.m11), rotateX: 0, rotateY: 0 };

  // Without a flat rotation both tilts are known over the whole turn, as a flipping card needs.
  if (Math.abs(m.m21) < 1e-6) {
    return {
      ...base,
      rotate: 0,
      rotateX: degrees(m.m23, m.m22),
      rotateY: degrees(m.m31, m.m11 / (scaleX || 1)),
    };
  }
  return {
    ...base,
    rotate: degrees(-m.m21, m.m22),
    rotateX: degrees(m.m23, Math.hypot(m.m21, m.m22)),
    rotateY: degrees(-m.m13 / (scaleX || 1), m.m33),
  };
}

const degrees = (sin: number, cos: number) => (Math.atan2(sin, cos) * 180) / Math.PI;

/**
 * What each channel of the next animation has to say to look like `shown`, given `under`: the styles
 * it will be played over.
 */
export function channels(
  host: Element,
  keys: readonly string[],
  shown: Rendered,
  under: Rendered,
): Channels {
  const inline = styleOf(host)['transform'];
  const tilts = keys.some((key) => key === 'rotateX' || key === 'rotateY');
  const based = !!inline && inline !== 'none';
  // Mirrors `composeElementKeyframes`: these go into `transform`, over the inline one only.
  const composed = based || (tilts && keys.some((key) => ATOMIC_KEYS.includes(key)));
  const matrixUnder = (key: string) =>
    based || !(tilts || composed) ? under.matrix[key] : key.startsWith('scale') ? 1 : 0;

  const result: Channels = { ...shown.other };
  for (const key of ['x', 'y', 'rotate', 'rotateX', 'rotateY']) {
    const own = (rendered: Rendered) => Number(rendered.own[key] ?? 0);
    result[key] = own(shown) + shown.matrix[key] - matrixUnder(key) - (composed ? own(under) : 0);
  }
  for (const key of ['scaleX', 'scaleY']) {
    const own = (rendered: Rendered) => Number(rendered.own[key]);
    result[key] =
      (own(shown) * shown.matrix[key]) / (matrixUnder(key) * (composed ? own(under) : 1) || 1);
  }
  result['scale'] = result['scaleX'];
  return result;
}
