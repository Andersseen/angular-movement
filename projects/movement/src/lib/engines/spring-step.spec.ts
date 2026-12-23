import { vi } from 'vitest';
import { resolveSpringParams, SpringParams, stepSpring } from './spring-step';

describe('stepSpring', () => {
  const settle = (params: SpringParams, frameSeconds: number) => {
    const state = { position: 0, velocity: 0 };
    for (let frame = 0; frame < 20_000; frame += 1) {
      stepSpring(state, 100, params, frameSeconds);
      if (!Number.isFinite(state.position)) return { finite: false, frame };
      if (Math.abs(state.position - 100) < 0.01 && Math.abs(state.velocity) < 0.01) {
        return { finite: true, frame };
      }
    }
    return { finite: true, frame: Infinity };
  };

  it('never diverges across a wide coefficient grid and frame rates', () => {
    let checked = 0;
    for (const stiffness of [10, 100, 170, 500, 1000, 5000, 1e5]) {
      for (const damping of [1, 10, 26, 60, 300, 1000]) {
        for (const mass of [0.05, 0.2, 1, 10]) {
          for (const frameSeconds of [1 / 120, 1 / 60, 1 / 30, 0.04]) {
            expect(settle({ stiffness, damping, mass }, frameSeconds).finite).toBe(true);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBe(672);
  });

  it('takes exactly one sub-step for the library defaults at 60 fps', () => {
    const state = { position: 0, velocity: 0 };
    stepSpring(state, 1, { stiffness: 170, damping: 26, mass: 1 }, 1 / 60);
    const v = 170 * 1 * (1 / 60);
    expect(state.velocity).toBeCloseTo(v, 12);
    expect(state.position).toBeCloseTo(v / 60, 12);
  });
});

/** Audit AM02: everything `resolveSpringParams` accepts must stay bounded, whatever the frame rate. */
describe('stepSpring over the whole accepted range', () => {
  /** Deterministic pseudo-random numbers in [0, 1) (mulberry32), so a failure is reproducible. */
  function random(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const energy = (state: { position: number; velocity: number }, target: number, p: SpringParams) =>
    0.5 * p.stiffness * (state.position - target) ** 2 + 0.5 * p.mass * state.velocity ** 2;

  it('never gains energy beyond the integration error, for 400 random springs', () => {
    const next = random(29);
    const logBetween = (low: number, high: number) => 10 ** (low + (high - low) * next());
    for (let i = 0; i < 400; i += 1) {
      const params = {
        stiffness: logBetween(-2, 12),
        damping: next() < 0.1 ? 0 : logBetween(-2, 9),
        mass: logBetween(-6, 4),
      };
      const natural = Math.sqrt(params.stiffness / params.mass);
      const state = { position: 0, velocity: (next() - 0.5) * 100 * natural };
      const initial = energy(state, 100, params);
      for (let frame = 0; frame < 120; frame += 1) {
        stepSpring(state, 100, params, 1 / 144 + next() * (0.04 - 1 / 144));
        const now = energy(state, 100, params);
        // A single Euler step may swing the energy within the bound; it must never build up.
        if (!(now <= initial * 2)) {
          throw new Error(`frame ${frame}: ${now} > ${initial} for ${JSON.stringify(params)}`);
        }
      }
    }
  });

  it.each([
    ['stiff', { stiffness: 1e12, damping: 1, mass: 1 }],
    ['overdamped', { stiffness: 100, damping: 1e7, mass: 1 }],
    ['light', { stiffness: 1e6, damping: 1e6, mass: 1e-6 }],
    ['critically damped', { stiffness: 1e12, damping: 2e6, mass: 1 }],
  ])('a %s spring follows the exact solution', (_name, params) => {
    const state = { position: 0, velocity: 0 };
    for (let frame = 0; frame < 600; frame += 1) stepSpring(state, 100, params, 1 / 30);
    expect(Math.abs(state.position - 100)).toBeLessThanOrEqual(100);

    // Two half steps of an exact solution land where one whole step does.
    const whole = { position: 0, velocity: 5 };
    const halves = { position: 0, velocity: 5 };
    stepSpring(whole, 100, params, 1 / 30);
    stepSpring(halves, 100, params, 1 / 60);
    stepSpring(halves, 100, params, 1 / 60);
    expect(halves.position).toBeCloseTo(whole.position, 3);
  });

  it('an undamped spring keeps its amplitude over 20,000 uneven frames', () => {
    const next = random(7);
    const state = { position: 0, velocity: 0 };
    let max = 0;
    for (let frame = 0; frame < 20_000; frame += 1) {
      stepSpring(state, 100, { stiffness: 170, damping: 0, mass: 1 }, 0.004 + next() * 0.036);
      max = Math.max(max, Math.abs(state.position - 100));
    }
    expect(max).toBeCloseTo(100, 3);
  });

  it('settles instead of returning NaN when the numbers overflow', () => {
    const state = { position: 0, velocity: 0 };
    stepSpring(state, 100, { stiffness: 1e300, damping: 1, mass: 1e-300 }, 1 / 60);
    expect(state).toEqual({ position: 100, velocity: 0 });
  });

  it('keeps underdamped overshoot, and none at or above critical damping', () => {
    const peak = (damping: number, frameSeconds: number) => {
      const state = { position: 0, velocity: 0 };
      let max = 0;
      for (let t = 0; t < 4; t += frameSeconds) {
        stepSpring(state, 100, { stiffness: 100, damping, mass: 1 }, frameSeconds);
        max = Math.max(max, state.position);
      }
      return max;
    };
    // Analytic peak for a damping ratio of 0.5: 100 · (1 + e^(−π·0.5/√0.75)) = 116.3.
    for (const fps of [30, 60, 120, 144]) {
      expect(peak(10, 1 / fps)).toBeGreaterThan(112);
      expect(peak(10, 1 / fps)).toBeLessThan(118);
      expect(peak(20, 1 / fps)).toBeLessThan(100.5);
      expect(peak(60, 1 / fps)).toBeLessThanOrEqual(100);
    }
  });

  it('keeps position and velocity continuous when it is retargeted', () => {
    const params = { stiffness: 170, damping: 26, mass: 1 };
    const state = { position: 0, velocity: 0 };
    for (let i = 0; i < 6; i += 1) stepSpring(state, 100, params, 1 / 60);
    const before = { ...state };
    stepSpring(state, -100, params, 1e-6);
    expect(state.position).toBeCloseTo(before.position, 2);
    expect(state.velocity).toBeCloseTo(before.velocity, 0);
  });
});

describe('resolveSpringParams', () => {
  const defaults = { stiffness: 1, damping: 2, mass: 3 };

  it('keeps valid values, including zero damping', () => {
    expect(resolveSpringParams({ stiffness: 9, damping: 0, mass: 0.5 }, defaults, 'x')).toEqual({
      stiffness: 9,
      damping: 0,
      mass: 0.5,
    });
  });

  it('replaces invalid values with defaults and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const invalid = { stiffness: 0, damping: -1, mass: Number.NaN };
    expect(resolveSpringParams(invalid, defaults, 'warns')).toEqual(defaults);
    expect(resolveSpringParams(invalid, defaults, 'warns')).toEqual(defaults);
    // One warning per distinct problem, however often it is resolved.
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
