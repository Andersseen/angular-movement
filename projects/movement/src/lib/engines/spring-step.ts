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
 * Upper bound on sub-steps in one `stepSpring` call. Only reached by extreme coefficients
 * (e.g. damping/mass ratios in the tens of thousands); the step that results is still stable for
 * every configuration in `spring-step.spec.ts`.
 */
const MAX_SUBSTEPS = 1000;

/**
 * The largest sub-step for which the semi-implicit Euler step used by both spring paths stays
 * stable: half of the reciprocal of the faster of the two rates in the system (natural frequency
 * `√(k/m)` and damping rate `c/m`). Well-conditioned springs (the library defaults included) get
 * one sub-step per 60 fps frame, so their output is unchanged.
 */
function stableStep({ stiffness, damping, mass }: SpringParams): number {
  return 0.5 / Math.max(damping / mass, Math.sqrt(stiffness / mass), Number.EPSILON);
}

/**
 * Advances `state` towards `target` by `dt` seconds, splitting `dt` into as many equal sub-steps as
 * stability requires. Before this existed each path took a single explicit step per frame, so a
 * stiff or light spring (e.g. `{ stiffness: 500, damping: 30, mass: 0.2 }`) diverged at 60 fps and
 * reached `NaN` when frames were throttled.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  params: SpringParams,
  dt: number,
): void {
  const count = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(dt / stableStep(params))));
  const h = dt / count;
  for (let i = 0; i < count; i += 1) {
    const force = -params.stiffness * (state.position - target) - params.damping * state.velocity;
    state.velocity += (force / params.mass) * h;
    state.position += state.velocity * h;
  }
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
