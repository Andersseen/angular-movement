import { splitTopLevel } from './css-value';

/**
 * Helpers for reading and writing composed CSS transforms.
 *
 * The library animates transform-related properties through several channels:
 * - WAAPI keyframes composed from `x`, `y`, `scale`, `rotate`, etc.
 * - Direct drag positioning (`moveDrag`).
 * - FLIP layout animations (`moveLayout`).
 *
 * To avoid these channels fighting over inline styles, every channel writes a
 * single `transform` string that preserves whatever base transform the element
 * already had. This is a pragmatic, WAAPI-compatible composition strategy:
 * one canonical `transform` property instead of a mix of `translate` / `scale`
 * / `rotate` atomics and `transform`.
 */

export interface TransformState {
  translateX: number;
  translateY: number;
  /** The part of the X translation that is not px (`-50%`, `calc(…)`), added to `translateX`. */
  translateXCss?: string;
  translateYCss?: string;
  scaleX: number;
  scaleY: number;
  rotate: number;
  rotateX: number;
  rotateY: number;
}

const DEFAULT_STATE: TransformState = {
  translateX: 0,
  translateY: 0,
  scaleX: 1,
  scaleY: 1,
  rotate: 0,
  rotateX: 0,
  rotateY: 0,
};

const TRANSLATE_RE = /translate(?:3d)?\(/i;
const SCALE_RE = /scale(?:3d)?\(([^)]+)\)/i;
const ROTATE_RE = /rotate\(([^)]+)\)/i;
const ROTATE_X_RE = /rotateX\(([^)]+)\)/i;
const ROTATE_Y_RE = /rotateY\(([^)]+)\)/i;

function parseNumber(value: string): number {
  const n = parseFloat(value);
  return Number.isNaN(n) ? 0 : n;
}

/** The argument list of the first `translate()` / `translate3d()`, nested parentheses included. */
function translateArguments(raw: string): string[] | null {
  const match = TRANSLATE_RE.exec(raw);
  if (!match) return null;
  const start = match.index + match[0].length;
  let depth = 1;
  for (let i = start; i < raw.length; i += 1) {
    if (raw[i] === '(') depth += 1;
    else if (raw[i] === ')' && (depth -= 1) === 0) {
      return splitTopLevel(raw.slice(start, i), ',');
    }
  }
  return null;
}

/** Splits one translate argument into its px amount and any non-px CSS expression. */
function parseComponent(value: string | undefined): { px: number; css?: string } {
  if (!value) return { px: 0 };
  if (/^[+-]?[\d.]+(?:e[+-]?\d+)?(?:px)?$/i.test(value)) return { px: parseNumber(value) };
  return { px: 0, css: value };
}

function parseScale(match: string): { x: number; y: number } {
  const parts = match.split(',').map((p) => parseNumber(p.trim()));
  return {
    x: parts[0] ?? 1,
    y: parts[1] ?? parts[0] ?? 1,
  };
}

/**
 * Reads the current transform state from an element.
 * Prefers inline `transform`, then falls back to computed style, then zero.
 */
export function readTransformState(el: Element): TransformState {
  const styledEl = el as HTMLElement;
  const raw = styledEl.style.transform || getComputedStyle(styledEl).transform;

  if (!raw || raw === 'none') {
    return { ...DEFAULT_STATE };
  }

  // getComputedStyle returns a matrix; we only parse raw transform strings here.
  if (!raw.includes('(')) {
    return { ...DEFAULT_STATE };
  }

  const state = { ...DEFAULT_STATE };

  const translate = translateArguments(raw);
  if (translate) {
    const x = parseComponent(translate[0]);
    const y = parseComponent(translate[1]);
    state.translateX = x.px;
    state.translateY = y.px;
    if (x.css) state.translateXCss = x.css;
    if (y.css) state.translateYCss = y.css;
  }

  const scaleMatch = SCALE_RE.exec(raw);
  if (scaleMatch) {
    const s = parseScale(scaleMatch[1]);
    state.scaleX = s.x;
    state.scaleY = s.y;
  }

  const rotateMatch = ROTATE_RE.exec(raw);
  if (rotateMatch) {
    state.rotate = parseNumber(rotateMatch[1]);
  }

  const rotateXMatch = ROTATE_X_RE.exec(raw);
  if (rotateXMatch) {
    state.rotateX = parseNumber(rotateXMatch[1]);
  }

  const rotateYMatch = ROTATE_Y_RE.exec(raw);
  if (rotateYMatch) {
    state.rotateY = parseNumber(rotateYMatch[1]);
  }

  return state;
}

/** The `translate()` function for a state, or `null` when it does not move the element. */
export function formatTranslate(state: TransformState): string | null {
  const { translateX: x, translateY: y, translateXCss: cx, translateYCss: cy } = state;
  if (x === 0 && y === 0 && !cx && !cy) return null;
  const component = (px: number, css: string | undefined) => {
    if (!css) return `${px}px`;
    return px === 0 ? css : `calc(${css} + ${px}px)`;
  };
  return `translate(${component(x, cx)}, ${component(y, cy)})`;
}

/**
 * Builds a canonical `transform` string from a transform state.
 */
export function formatTransform(state: TransformState): string {
  const parts: string[] = [];

  if (state.rotateX !== 0 || state.rotateY !== 0) {
    parts.push(`perspective(1200px)`);
  }

  const translate = formatTranslate(state);
  if (translate) parts.push(translate);

  if (state.rotate !== 0) {
    parts.push(`rotate(${state.rotate}deg)`);
  }

  if (state.rotateX !== 0) {
    parts.push(`rotateX(${state.rotateX}deg)`);
  }

  if (state.rotateY !== 0) {
    parts.push(`rotateY(${state.rotateY}deg)`);
  }

  if (state.scaleX !== 1 || state.scaleY !== 1) {
    if (state.scaleX === state.scaleY) {
      parts.push(`scale(${state.scaleX})`);
    } else {
      parts.push(`scale(${state.scaleX}, ${state.scaleY})`);
    }
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Applies a composed transform to an element, preserving its base transform state.
 * `delta` values are merged on top of the existing base state.
 */
export function applyComposedTransform(
  el: Element,
  delta: Partial<TransformState>,
  base?: TransformState,
): void {
  const state = base ?? readTransformState(el);
  const next: TransformState = {
    translateXCss: state.translateXCss,
    translateYCss: state.translateYCss,
    translateX: state.translateX + (delta.translateX ?? 0),
    translateY: state.translateY + (delta.translateY ?? 0),
    scaleX: state.scaleX * (delta.scaleX ?? 1),
    scaleY: state.scaleY * (delta.scaleY ?? 1),
    rotate: state.rotate + (delta.rotate ?? 0),
    rotateX: state.rotateX + (delta.rotateX ?? 0),
    rotateY: state.rotateY + (delta.rotateY ?? 0),
  };

  (el as HTMLElement).style.transform = formatTransform(next);
}

/**
 * Resets the inline transform to the base state (without any delta).
 * Useful when a drag finishes and the animation engine takes over.
 */
export function resetTransformToBase(el: Element, base: TransformState): void {
  (el as HTMLElement).style.transform = formatTransform(base);
}

/** The 2D transform the browser is rendering right now, running animations included. */
export interface RenderedTransform {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  /** Degrees. */
  rotate: number;
}

/**
 * Reads the transform as currently rendered, via the computed matrix.
 *
 * Unlike {@link readTransformState} this sees a WAAPI animation's in-flight value and resolves
 * units such as percentages, so it is the right source when a gesture has to take over from an
 * animation without a visible jump. Returns `null` when the environment has no `DOMMatrix`
 * (jsdom) or the transform is 3D — callers keep their own bookkeeping as the fallback.
 *
 * Assumes the canonical `translate → rotate → scale` order that {@link formatTransform} writes, so
 * the matrix's `e`/`f` are the translation, and ignores skew.
 */
export function readRenderedTransform(el: Element): RenderedTransform | null {
  const view = el.ownerDocument?.defaultView;
  const Matrix = view?.DOMMatrix;
  if (!view || typeof Matrix !== 'function') return null;

  try {
    const css = view.getComputedStyle(el);
    const raw = css.transform;
    const matrix = !raw || raw === 'none' ? new Matrix() : new Matrix(raw);
    if (!matrix.is2D) return null;

    // The individual `translate` property composes before `transform`; add it when present.
    let extraX = 0;
    let extraY = 0;
    const individual = css.translate;
    if (individual && individual !== 'none') {
      // Computed `translate` keeps percentages; they resolve against the element's own box.
      const resolve = (part: string | undefined, basis: number) => {
        if (!part) return 0;
        return part.endsWith('%') ? (parseNumber(part) / 100) * basis : parseNumber(part);
      };
      const [px, py] = splitTopLevel(individual, ' ');
      const box = el as HTMLElement;
      extraX = resolve(px, box.offsetWidth);
      extraY = resolve(py, box.offsetHeight);
    }

    return {
      translateX: matrix.e + extraX,
      translateY: matrix.f + extraY,
      scaleX: Math.hypot(matrix.a, matrix.b),
      scaleY: Math.hypot(matrix.c, matrix.d),
      rotate: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
    };
  } catch {
    return null;
  }
}

/**
 * Returns true if the element currently has any inline transform set by us.
 */
export function hasInlineTransform(el: Element): boolean {
  return !!(el as HTMLElement).style.transform;
}
