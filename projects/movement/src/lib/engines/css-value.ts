import { movementWarn } from '../dev-warn';

/**
 * The unit contract for transform-related keyframe values.
 *
 * | Channel                     | Number means | Strings accepted                                |
 * | --------------------------- | ------------ | ----------------------------------------------- |
 * | `x`, `y`                    | px           | any CSS length or percentage, `calc()` & co.    |
 * | `blur`                      | px           | any CSS length (no percentage), `calc()` & co.  |
 * | `rotate`, `rotateX/Y`       | deg          | `deg`, `rad`, `turn`, `grad`, `calc()` & co.    |
 * | `scale`, `scaleX/Y`, `opacity` | factor    | unitless or percentage, `calc()` & co.          |
 *
 * A unitless numeric string (`'10'`) means the same as the number. `calc()`, `min()`, `max()`,
 * `clamp()` and `var()` are handed to the browser untouched. Anything else is reported in
 * development and replaced by the channel's neutral value, so a keyframe never contains `NaN`.
 */

type Value = number | string;

const NUMERIC = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z]*|%)$/i;
const LENGTH_UNIT =
  /^(?:px|%|em|rem|ex|ch|lh|rlh|vw|vh|vi|vb|vmin|vmax|[sld]v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max)|cm|mm|q|in|pt|pc)$/i;
const ANGLE_TO_DEG: Record<string, number> = {
  deg: 1,
  grad: 0.9,
  turn: 360,
  rad: 180 / Math.PI,
};
/** A CSS `<number>`: optional sign, digits with an optional fraction or a bare fraction, exponent. */
export const CSS_NUMBER = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?';

/** True for a length or angle unit this library knows, without the number. */
export function isCssUnit(unit: string): boolean {
  return LENGTH_UNIT.test(unit) || unit.toLowerCase() in ANGLE_TO_DEG;
}

const CSS_FUNCTION = /^(?:calc|min|max|clamp|var)\(.*\)$/i;

const reported = new Set<string>();

function reject<T>(channel: string, value: Value, fallback: T): T {
  const key = `${channel}:${String(value)}`;
  // Springs compose one keyframe per simulated frame; report each bad value once.
  if (!reported.has(key)) {
    if (reported.size > 100) reported.clear();
    reported.add(key);
    movementWarn(
      `Unsupported value ${JSON.stringify(value)} for "${channel}". ` +
        `Using ${JSON.stringify(fallback)} instead.`,
    );
  }
  return fallback;
}

function balanced(value: string): boolean {
  let depth = 0;
  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')' && (depth -= 1) < 0) return false;
  }
  return depth === 0;
}

function parse(value: Value): { amount: number; unit: string } | { css: string } | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { amount: value, unit: '' } : null;
  }
  const text = value.trim();
  if (CSS_FUNCTION.test(text)) return balanced(text) ? { css: text } : null;
  const match = NUMERIC.exec(text);
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) ? { amount, unit: match[2].toLowerCase() } : null;
}

/** A CSS `<length-percentage>` (or `<length>` when `percentage` is false). */
export function toLength(value: Value, channel: string, percentage = true): string {
  const parsed = parse(value);
  if (parsed && 'css' in parsed) return parsed.css;
  if (parsed) {
    const unit = parsed.unit || 'px';
    if (LENGTH_UNIT.test(unit) && (percentage || unit !== '%')) return `${parsed.amount}${unit}`;
  }
  return reject(channel, value, '0px');
}

/** Degrees as a number, or a CSS expression the browser has to resolve. */
export function toAngle(value: Value, channel: string): number | string {
  const parsed = parse(value);
  if (parsed && 'css' in parsed) return parsed.css;
  if (parsed) {
    const factor = ANGLE_TO_DEG[parsed.unit || 'deg'];
    if (factor !== undefined) return parsed.amount * factor;
  }
  return reject(channel, value, 0);
}

/** A unitless factor, or a CSS expression the browser has to resolve. */
export function toFactor(value: Value, channel: string, neutral = 1): number | string {
  const parsed = parse(value);
  if (parsed && 'css' in parsed) return parsed.css;
  if (parsed && parsed.unit === '') return parsed.amount;
  if (parsed && parsed.unit === '%') return parsed.amount / 100;
  return reject(channel, value, neutral);
}

/**
 * Interpolates two values of one channel in JavaScript, for the spring simulation and
 * per-property transitions. Matching units stay arithmetic; a number or a zero adopts the other
 * side's unit; anything else becomes a standard `calc()` the browser resolves.
 */
export function interpolateCssValue(from: Value, to: Value, p: number, channel: string): Value {
  // Exact endpoints keep the authored spelling. Outside [0, 1] the value is extrapolated.
  if (p === 0) return from;
  if (p === 1) return to;
  if (typeof from === 'number' && typeof to === 'number') return from + (to - from) * p;

  const angle = channel.startsWith('rotate');
  const factor = channel === 'opacity' || channel.startsWith('scale');
  if (angle || factor) {
    const a = angle ? toAngle(from, channel) : toFactor(from, channel);
    const b = angle ? toAngle(to, channel) : toFactor(to, channel);
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * p;
    const unit = (v: number | string) => (typeof v === 'number' && angle ? `${v}deg` : `${v}`);
    return `calc(${unit(a)} * ${1 - p} + ${unit(b)} * ${p})`;
  }

  const percentage = channel !== 'blur';
  const a = toLength(from, channel, percentage);
  const b = toLength(to, channel, percentage);
  const left = NUMERIC.exec(a);
  const right = NUMERIC.exec(b);
  if (left && right) {
    const x = Number(left[1]);
    const y = Number(right[1]);
    const unit = x === 0 ? right[2] : left[2];
    if (left[2] === right[2] || x === 0 || y === 0) return `${x + (y - x) * p}${unit}`;
  }
  return `calc(${a} * ${1 - p} + ${b} * ${p})`;
}

/** Splits on separators that are not inside parentheses, so `calc(a + b) 0px` stays two parts. */
export function splitTopLevel(value: string, separator: ' ' | ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    if (depth === 0 && char === separator) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
