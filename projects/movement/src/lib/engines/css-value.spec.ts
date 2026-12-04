import { composeElementKeyframes, composeInterpolatedKeyframe } from './keyframe-composer';
import { interpolateCssValue, toAngle, toFactor, toLength } from './css-value';
import { readTransformState, formatTransform } from './transform-state';

describe('transform unit contract', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => (warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)));
  afterEach(() => warn.mockRestore());

  const translateOf = (x: (number | string)[], y?: (number | string)[]) =>
    composeElementKeyframes(document.createElement('div'), { x, ...(y && { y }) }).map(
      (k) => (k as Record<string, unknown>)['translate'],
    );

  it('keeps numbers and unitless strings as px', () => {
    expect(translateOf([0, 40], ['10', -5])).toEqual(['0px 10px', '40px -5px']);
  });

  it('preserves explicit units, percentages and CSS functions', () => {
    expect(translateOf(['0%', '-50%'])).toEqual(['0% 0px', '-50% 0px']);
    expect(translateOf(['12px', '+2.5rem'])).toEqual(['12px 0px', '2.5rem 0px']);
    expect(translateOf(['calc(100% - 4px)', 'var(--x)'])).toEqual([
      'calc(100% - 4px) 0px',
      'var(--x) 0px',
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('never emits NaN for malformed input and reports each bad value once', () => {
    const bad = ['banana', '10bananas', 'calc(1px', '', NaN, Infinity];
    for (const value of bad) {
      expect(toLength(value, 'x')).toBe('0px');
      expect(toAngle(value, 'rotate')).toBe(0);
      expect(toFactor(value, 'scale')).toBe(1);
    }
    const before = warn.mock.calls.length;
    toLength('banana', 'x');
    expect(warn.mock.calls.length).toBe(before);
    expect(before).toBeGreaterThan(0);
  });

  it('normalizes angles and factors', () => {
    expect(toAngle('0.5turn', 'rotate')).toBe(180);
    expect(toAngle('360deg', 'rotate')).toBe(360);
    expect(toFactor('50%', 'scale')).toBe(0.5);
    expect(toLength('50%', 'blur', false)).toBe('0px');
  });

  it('interpolates matching units arithmetically and mixed units with calc()', () => {
    expect(interpolateCssValue('0%', '-50%', 0.5, 'x')).toBe('-25%');
    expect(interpolateCssValue(0, '-50%', 0.5, 'x')).toBe('-25%');
    expect(interpolateCssValue('2rem', '4rem', 0.5, 'x')).toBe('3rem');
    expect(interpolateCssValue('10px', '50%', 0.5, 'x')).toBe('calc(10px * 0.5 + 50% * 0.5)');
    expect(interpolateCssValue('0deg', '1turn', 0.5, 'rotate')).toBe(180);
  });

  it('spring/per-property interpolation moves through percentages instead of snapping', () => {
    const mid = composeInterpolatedKeyframe({ x: ['0%', '-50%'] }, 0, 1, 0.5);
    expect(mid.translate).toBe('-25% 0px');
  });

  it('composes percentages on top of an inline base transform without losing units', () => {
    const el = document.createElement('div');
    el.style.transform = 'translate(10px, 0px)';
    const frames = composeElementKeyframes(el, { x: ['0%', '-50%'] }) as { transform: string }[];
    expect(frames.map((f) => f.transform)).toEqual([
      'translate(calc(0% + 10px), 0px)',
      'translate(calc(-50% + 10px), 0px)',
    ]);
  });

  it('round-trips a percentage base such as centering', () => {
    const el = document.createElement('div');
    el.style.transform = 'translate(-50%, -50%)';
    expect(formatTransform(readTransformState(el))).toBe('translate(-50%, -50%)');
  });
});
