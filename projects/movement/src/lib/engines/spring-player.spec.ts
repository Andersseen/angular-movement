import { vi } from 'vitest';
import { SpringPlayer } from './spring-player';
import { MoveKeyframes, MoveSpring } from '../presets/presets.types';

function createAnimationMock(): Animation {
  const listeners = new Map<string, EventListener>();
  let time: CSSNumberish | null = 0;

  return {
    play: vi.fn(),
    pause: vi.fn(),
    cancel: vi.fn(),
    commitStyles: vi.fn(),
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      listeners.set(type, listener);
    }),
    get currentTime() {
      return time;
    },
    set currentTime(next: CSSNumberish | null) {
      time = next;
    },
    get playState() {
      return 'running' as AnimationPlayState;
    },
    dispatchFinish() {
      listeners.get('finish')?.(new Event('finish'));
    },
  } as unknown as Animation & { dispatchFinish: () => void };
}

describe('SpringPlayer', () => {
  it('resolves immediately when WAAPI is unavailable', async () => {
    const host = document.createElement('div');
    const onDone = vi.fn();

    const player = new SpringPlayer(host, { opacity: [0, 1] }, {}, 0, 1, onDone);
    await player.finished;

    expect(onDone).toHaveBeenCalledOnce();
  });

  it('generates spring keyframes and plays them with linear easing', async () => {
    const host = document.createElement('div');
    const animation = createAnimationMock() as Animation & { dispatchFinish: () => void };
    const animate = vi.fn(() => animation);
    const onDone = vi.fn();
    Object.defineProperty(host, 'animate', { value: animate });

    const player = new SpringPlayer(
      host,
      { opacity: [0, 1], y: [24, 0] },
      { stiffness: 120, damping: 16 },
      25,
      1,
      onDone,
    );
    player.currentTime = 42;
    player.play();
    player.pause();
    animation.dispatchFinish();
    await player.finished;

    expect(animate).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ opacity: expect.any(Number) })]),
      expect.objectContaining({ delay: 25, easing: 'linear', fill: 'both', iterations: 1 }),
    );
    expect(player.currentTime).toBe(42);
    expect(animation.play).toHaveBeenCalledOnce();
    expect(animation.pause).toHaveBeenCalledOnce();
    expect(animation.commitStyles).toHaveBeenCalledOnce();
    expect(animation.cancel).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('resolves without animating when frames cannot produce spring segments', async () => {
    const host = document.createElement('div');
    const animate = vi.fn();
    const onDone = vi.fn();
    Object.defineProperty(host, 'animate', { value: animate });

    const player = new SpringPlayer(host, { opacity: [1] }, {}, 0, 1, onDone);
    await player.finished;

    expect(animate).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledOnce();
  });
});

// Spec 026: a stiff or light spring diverged in the fixed 60 fps simulation, producing up to 600
// keyframes that flicker between the clamped endpoints before the final snap.
describe('SpringPlayer stability (spec 026)', () => {
  function keyframesFor(config: MoveSpring): Keyframe[] {
    const host = document.createElement('div');
    const animate = vi.fn(() => createAnimationMock());
    Object.defineProperty(host, 'animate', { value: animate });
    new SpringPlayer(host, { opacity: [0, 1] }, config, 0, 1);
    return (animate.mock.calls[0] as unknown as [Keyframe[]])[0];
  }

  it.each([
    { stiffness: 500, damping: 30, mass: 0.2 },
    { stiffness: 300, damping: 60, mass: 0.5 },
    { stiffness: 5000, damping: 200, mass: 1 },
  ])('settles %o without flickering between endpoints', (config) => {
    const opacities = keyframesFor(config).map((frame) => Number(frame['opacity']));
    expect(opacities.every(Number.isFinite)).toBe(true);
    expect(opacities.at(-1)).toBe(1);
    // A settling spring reaches the end well inside the 10 s simulation cap.
    expect(opacities.length).toBeLessThan(300);
    let reversals = 0;
    for (let i = 2; i < opacities.length; i += 1) {
      const a = opacities[i - 1] - opacities[i - 2];
      const b = opacities[i] - opacities[i - 1];
      if (a * b < 0) reversals += 1;
    }
    expect(reversals).toBeLessThan(10);
  });

  it('keeps the keyframes of a well-conditioned spring unchanged', () => {
    // Defaults (100/10/1) need one sub-step per frame, so the output equals the plain Euler step.
    const frames = keyframesFor({});
    let x = 0;
    let v = 0;
    const expected: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      expected.push(Math.min(Math.max(x, 0), 1));
      const d = x - 1;
      v += ((-100 * d - 10 * v) / 1) * (1 / 60);
      x += v * (1 / 60);
      if (Math.abs(d) < 0.001 && Math.abs(v) < 0.001) break;
    }
    expected.push(1);
    expect(frames.map((f) => Number(f['opacity']))).toEqual(expected);
  });

  it.each([{ mass: 0 }, { stiffness: -1 }, { damping: Number.NaN }, { velocity: Number.NaN }])(
    'falls back to defaults for invalid %o instead of emitting NaN',
    (config) => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const opacities = keyframesFor(config).map((frame) => Number(frame['opacity']));
      expect(opacities.every(Number.isFinite)).toBe(true);
      expect(opacities.at(-1)).toBe(1);
    },
  );
});

// Spec 028: position was clamped to [0, 1], so an underdamped spring stopped at the target, held,
// and dipped back instead of going past it.
describe('SpringPlayer overshoot (spec 028)', () => {
  function play(frames: MoveKeyframes, config: MoveSpring = {}): Keyframe[] {
    const host = document.createElement('div');
    const animate = vi.fn(() => createAnimationMock());
    Object.defineProperty(host, 'animate', { value: animate });
    new SpringPlayer(host, frames, config, 0, 1);
    return (animate.mock.calls[0] as unknown as [Keyframe[]])[0];
  }
  const translateY = (frame: Keyframe) => parseFloat(String(frame['translate']).split(' ')[1]);

  it('carries a translation past its target by the spring peak', () => {
    const y = play({ y: [0, 100] }).map(translateY);
    expect(Math.max(...y)).toBeGreaterThan(114.1);
    expect(Math.max(...y)).toBeLessThan(115.1);
    expect(y.at(-1)).toBe(100);
  });

  it('overshoots below zero when travelling backwards', () => {
    const y = play({ y: [100, 0] }).map(translateY);
    expect(Math.min(...y)).toBeLessThan(-14);
  });

  it('overshoots rotation in 2D and 3D', () => {
    const flat = play({ rotate: [0, 90] }).map((f) => parseFloat(String(f['rotate'])));
    expect(Math.max(...flat)).toBeGreaterThan(100);

    const tilted = play({ rotateX: [0, 90] }).map((f) =>
      Number(/rotateX\(([-\d.]+)deg/.exec(String(f['transform']))![1]),
    );
    expect(Math.max(...tilted)).toBeGreaterThan(100);
  });

  it('overshoots string lengths and calc() values', () => {
    const percent = play({ x: ['0%', '100%'] }).map((f) => parseFloat(String(f['translate'])));
    expect(Math.max(...percent)).toBeGreaterThan(114);

    const mixed = play({ x: ['10px', '50%'] }).map((f) => String(f['translate']));
    const weights = mixed.map((v) => Number(/50% \* ([-\d.]+)\)/.exec(v)?.[1] ?? 0));
    expect(Math.max(...weights)).toBeGreaterThan(1.1);
  });

  it('keeps opacity inside [0, 1]', () => {
    for (const range of [
      [0, 1],
      [1, 0],
    ] as const) {
      const values = play({ opacity: range }).map((f) => Number(f['opacity']));
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThanOrEqual(1);
    }
  });

  it('never makes blur or scale negative', () => {
    const frames = play({ blur: [12, 0], scale: [1, 0] });
    for (const frame of frames) {
      expect(parseFloat(String(frame['filter']).slice('blur('.length))).toBeGreaterThanOrEqual(0);
      expect(Number(frame['scale'])).toBeGreaterThanOrEqual(0);
    }
    const unit = play({ blur: ['1rem', '0rem'], scaleX: [1, 0] });
    for (const frame of unit) {
      expect(String(frame['filter'])).not.toContain('blur(-');
      expect(String(frame['scale'])).not.toContain('-');
    }
  });

  it('keeps an authored negative scale', () => {
    const flip = play({ scaleX: [1, -1] }).map((f) => Number(String(f['scale']).split(' ')[0]));
    expect(flip.at(-1)).toBe(-1);
    expect(Math.min(...flip)).toBeLessThan(-1.2);
  });

  it('lets scale pass its target when that stays positive', () => {
    const scale = play({ scale: [0.5, 1] }).map((f) => Number(f['scale']));
    expect(Math.max(...scale)).toBeGreaterThan(1.05);
  });

  it('keeps other properties inside their range', () => {
    const values = play({ strokeDashoffset: [100, 0] } as MoveKeyframes).map((f) =>
      Number(f['strokeDashoffset']),
    );
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(100);
  });

  it('leaves a critically damped spring exactly as before', () => {
    let x = 0;
    let v = 0;
    const expected: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      expected.push(Math.min(Math.max(x, 0), 1) * 100);
      const d = x - 1;
      v += (-100 * d - 20 * v) * (1 / 60);
      x += v * (1 / 60);
      if (Math.abs(d) < 0.001 && Math.abs(v) < 0.001) break;
    }
    expected.push(100);
    expect(play({ y: [0, 100] }, { damping: 20 }).map(translateY)).toEqual(expected);
  });
});
