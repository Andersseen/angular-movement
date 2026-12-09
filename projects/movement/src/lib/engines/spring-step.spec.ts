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
