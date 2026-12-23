import { MoveSpring } from '../presets/presets.types';
import { movementWarn } from '../dev-warn';

/** Resolved, validated spring coefficients. */
export interface SpringParams {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

const warned = new Set<string>();

/** Mutable position/velocity pair advanced in place by `stepSpring`. */
export interface SpringState {
  position: number;
  velocity: number;
}

/**
 * The largest step for which the semi-implicit Euler step used by both spring paths is accurate
 * enough: half of the reciprocal of the faster of the two rates in the system (natural frequency
 * `√(k/m)` and damping rate `c/m`). Well-conditioned springs (the library defaults included) stay
 * under it at 60 fps.
 */
function stableStep({ stiffness, damping, mass }: SpringParams): number {
  return 0.5 / Math.max(damping / mass, Math.sqrt(stiffness / mass), Number.EPSILON);
}

/**
 * Advances `state` towards `target` by `dt` seconds: one Euler step when `dt` is small for this
 * spring, the exact solution otherwise. Constant work either way, for any coefficients and frame rate.
 *
 * A plain Euler step diverges for a stiff or light spring (`{ stiffness: 500, damping: 30, mass: 0.2 }`
 * at 60 fps). Splitting it into sub-steps, the previous fix, needed a cap and still gained energy when
 * the frame rate varied, because each frame then used a different sub-step. An undamped spring always
 * takes the exact path for the same reason: nothing would remove the error it accumulates.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  params: SpringParams,
  dt: number,
): void {
  if (params.damping > 0 && dt <= stableStep(params)) {
    const force = -params.stiffness * (state.position - target) - params.damping * state.velocity;
    state.velocity += (force / params.mass) * dt;
    state.position += state.velocity * dt;
  } else {
    solveSpring(state, target, params, dt);
  }

  // Coefficients or distances near the limits of a double can still overflow; a caller must never
  // receive `NaN`, so such a spring is treated as already settled.
  if (!Number.isFinite(state.position) || !Number.isFinite(state.velocity)) {
    state.position = target;
    state.velocity = 0;
  }
}

/** The closed-form solution of `m·x″ + c·x′ + k·x = 0` after `dt` seconds: stable for any step. */
function solveSpring(
  state: SpringState,
  target: number,
  { stiffness, damping, mass }: SpringParams,
  dt: number,
): void {
  const x0 = state.position - target;
  const v0 = state.velocity;
  const decay = damping / (2 * mass);
  const squared = stiffness / mass;
  const discriminant = decay * decay - squared;

  if (discriminant > 0) {
    // Overdamped. The slow root comes from the product of the roots; subtracting two nearly equal
    // numbers instead would lose all its precision.
    const fast = -(decay + Math.sqrt(discriminant));
    const slow = squared / fast;
    const b = (v0 - fast * x0) / (slow - fast);
    const a = x0 - b;
    const fastTerm = a * Math.exp(fast * dt);
    const slowTerm = b * Math.exp(slow * dt);
    state.position = target + fastTerm + slowTerm;
    state.velocity = fast * fastTerm + slow * slowTerm;
    return;
  }

  const envelope = Math.exp(-decay * dt);
  if (discriminant === 0) {
    const b = v0 + decay * x0;
    state.position = target + envelope * (x0 + b * dt);
    state.velocity = envelope * (b - decay * (x0 + b * dt));
    return;
  }

  const omega = Math.sqrt(-discriminant);
  const b = (v0 + decay * x0) / omega;
  const cos = Math.cos(omega * dt);
  const sin = Math.sin(omega * dt);
  state.position = target + envelope * (x0 * cos + b * sin);
  state.velocity = envelope * ((b * omega - decay * x0) * cos - (x0 * omega + decay * b) * sin);
}

/**
 * Validates user spring coefficients. A non-finite or non-positive `stiffness`/`mass`, or a
 * non-finite or negative `damping`, cannot describe a settling spring (it divides by zero or grows
 * without bound); such a value is replaced by the caller's default with one development warning.
 */
export function resolveSpringParams(
  config: MoveSpring,
  defaults: SpringParams,
  context: string,
): SpringParams {
  const pick = (key: keyof SpringParams, valid: (value: number) => boolean): number => {
    const value = config[key];
    if (value === undefined) return defaults[key];
    if (typeof value === 'number' && valid(value)) return value;
    const message = `${context}: spring ${key} ${String(value)} is not valid; using the default ${defaults[key]}.`;
    // Once per distinct problem, not once per retarget or per player.
    if (!warned.has(message)) {
      warned.add(message);
      movementWarn(message);
    }
    return defaults[key];
  };
  const mass = pick('mass', (v) => Number.isFinite(v) && v > 0);
  if (config.dampingRatio !== undefined || config.response !== undefined) {
    return designerParams(config, defaults, mass, context);
  }
  return {
    stiffness: pick('stiffness', (v) => Number.isFinite(v) && v > 0),
    damping: pick('damping', (v) => Number.isFinite(v) && v >= 0),
    mass,
  };
}

function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  movementWarn(message);
}

/**
 * `stiffness = m·(2π/response)²`, `damping = m·4π·dampingRatio/response`. A missing one of the pair
 * is derived from the call site's default spring.
 */
function designerParams(
  config: MoveSpring,
  defaults: SpringParams,
  mass: number,
  context: string,
): SpringParams {
  if (config.stiffness !== undefined || config.damping !== undefined) {
    warnOnce(
      `${context}: dampingRatio/response and stiffness/damping were both given; ` +
        'using dampingRatio/response.',
    );
  }

  const pick = (
    key: 'dampingRatio' | 'response',
    valid: (value: number) => boolean,
    fallback: number,
  ): number => {
    const value = config[key];
    if (value === undefined) return fallback;
    if (Number.isFinite(value) && valid(value)) return value;
    warnOnce(`${context}: spring ${key} ${String(value)} is not valid; using the default.`);
    return fallback;
  };

  const ratio = pick(
    'dampingRatio',
    (v) => v >= 0,
    defaults.damping / (2 * Math.sqrt(defaults.stiffness * defaults.mass)),
  );
  const response = pick(
    'response',
    (v) => v > 0,
    2 * Math.PI * Math.sqrt(defaults.mass / defaults.stiffness),
  );

  return {
    stiffness: mass * ((2 * Math.PI) / response) ** 2,
    damping: (mass * 4 * Math.PI * ratio) / response,
    mass,
  };
}

/** A finite initial velocity, or 0. */
export function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
