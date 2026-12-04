import { Component, ElementRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';
import { cancelActivePlayer } from '../engines/active-player-registry';
import { provideMovement } from '../providers/provide-movement';
import { injectMotionScope, MoveMotionContext, MoveMotionScope } from './motion-scope';

/** A controllable stand-in for a player: `finish()` ends it naturally, `cancel()` does not. */
class FakePlayer implements AnimationControls {
  cancelled = false;
  settled = false;
  currentTime = 0;
  #resolve!: () => void;
  readonly finished = new Promise<void>((resolve) => (this.#resolve = resolve));

  constructor(
    readonly target: Element,
    readonly delay: number,
  ) {}

  play = vi.fn();
  pause = vi.fn();

  finish(): void {
    this.settled = true;
    this.#resolve();
  }

  cancel(): void {
    if (!this.settled) this.cancelled = true;
    this.finish();
  }
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

describe('injectMotionScope', () => {
  let players: FakePlayer[];
  let a: HTMLElement;
  let b: HTMLElement;

  function setup(config: Parameters<typeof provideMovement>[0] = {}, platform = 'browser') {
    TestBed.configureTestingModule({
      providers: [provideMovement(config), { provide: PLATFORM_ID, useValue: platform }],
    });
    vi.spyOn(TestBed.inject(AnimationEngine), 'play').mockImplementation((host, _frames, o) => {
      if (platform !== 'browser' || o?.disabled) return null;
      const player = new FakePlayer(host, o?.delay ?? 0);
      players.push(player);
      return player;
    });
    return TestBed.runInInjectionContext(() => injectMotionScope());
  }

  beforeEach(() => {
    players = [];
    a = document.body.appendChild(document.createElement('div'));
    b = document.body.appendChild(document.createElement('div'));
  });

  afterEach(() => {
    a.remove();
    b.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const fade = (m: MoveMotionContext, target: Element) => m.animate(target, { opacity: [0, 1] });
  const move = (m: MoveMotionContext, target: Element) => m.animate(target, { x: [0, 10] });

  /** Two stages; `later` records whether anything after the first stage was reached. */
  function twoStages(scope: MoveMotionScope) {
    const later = vi.fn();
    const result = scope.run(async (m) => {
      await fade(m, a);
      later();
      await fade(m, b);
      return 'done';
    });
    return { later, result };
  }

  it('runs a sequence in order and completes with the body value', async () => {
    const { later, result } = twoStages(setup());
    expect(players.map((p) => p.target)).toEqual([a]);
    players[0].finish();
    await flush();
    expect(players.map((p) => p.target)).toEqual([a, b]);
    players[1].finish();

    await expect(result).resolves.toEqual({
      status: 'completed',
      value: 'done',
      motionSkipped: false,
    });
    expect(later).toHaveBeenCalledOnce();
  });

  it('waits for every parallel child, including unawaited ones', async () => {
    const scope = setup();
    const settled = vi.fn();
    const result = scope.run((m) => {
      void fade(m, a);
      void fade(m, b);
    });
    void result.then(settled);

    players[0].finish();
    await flush();
    expect(settled).not.toHaveBeenCalled();
    players[1].finish();
    await expect(result).resolves.toMatchObject({ status: 'completed' });
  });

  it('never starts the stage after a cancellation, and cancels the active player', async () => {
    const scope = setup();
    const { later, result } = twoStages(scope);
    scope.cancel();
    scope.cancel();

    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'cancelled' });
    await flush();
    expect(players).toHaveLength(1);
    expect(players[0].cancelled).toBe(true);
    expect(later).not.toHaveBeenCalled();
  });

  it('does nothing when cancelled with no run, or after completion', async () => {
    const scope = setup();
    scope.cancel();
    const result = scope.run((m) => fade(m, a));
    players[0].finish();
    await expect(result).resolves.toMatchObject({ status: 'completed' });
    scope.cancel();
    expect(players[0].cancelled).toBe(false);
  });

  it('cancelled before its first stage, a body cannot start one', async () => {
    const scope = setup();
    let attempted: unknown;
    const result = scope.run(async (m) => {
      await Promise.resolve();
      try {
        await fade(m, a);
      } catch (error) {
        attempted = error;
      }
    });
    scope.cancel();

    await expect(result).resolves.toMatchObject({ status: 'cancelled' });
    await flush();
    expect(attempted).toBeDefined();
    expect(players).toHaveLength(0);
  });

  it('supersedes A and B when C starts', async () => {
    const scope = setup();
    const first = twoStages(scope);
    const second = twoStages(scope);
    const third = twoStages(scope);

    await expect(first.result).resolves.toEqual({ status: 'cancelled', reason: 'superseded' });
    await expect(second.result).resolves.toEqual({ status: 'cancelled', reason: 'superseded' });
    players.at(-1)!.finish();
    await flush();
    players.at(-1)!.finish();
    await expect(third.result).resolves.toMatchObject({ status: 'completed' });
    expect(first.later).not.toHaveBeenCalled();
    expect(second.later).not.toHaveBeenCalled();
  });

  it('cancels with the owner and refuses later runs', async () => {
    const scope = setup();
    const { later, result } = twoStages(scope);
    TestBed.resetTestingModule();

    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'destroyed' });
    const body = vi.fn();
    await expect(scope.run(body)).resolves.toEqual({ status: 'cancelled', reason: 'destroyed' });
    expect(body).not.toHaveBeenCalled();
    expect(later).not.toHaveBeenCalled();
    expect(players[0].cancelled).toBe(true);
  });

  it('is destroyed with the component that created it', async () => {
    setup();
    @Component({ template: '' })
    class Host {
      readonly motion = injectMotionScope();
    }
    const fixture = TestBed.createComponent(Host);
    const result = fixture.componentInstance.motion.run((m) => fade(m, a));
    fixture.destroy();
    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'destroyed' });
  });

  it('clears a pending delay on cancellation', async () => {
    vi.useFakeTimers();
    const scope = setup();
    const result = scope.run(async (m) => {
      await m.delay('2s');
      await fade(m, a);
    });
    expect(vi.getTimerCount()).toBe(1);
    scope.cancel();

    await expect(result).resolves.toMatchObject({ status: 'cancelled' });
    expect(vi.getTimerCount()).toBe(0);
    expect(players).toHaveLength(0);
  });

  it('continues after a delay that elapses', async () => {
    vi.useFakeTimers();
    const scope = setup();
    void scope.run(async (m) => {
      await m.delay(100);
      await fade(m, a);
    });
    await vi.advanceTimersByTimeAsync(99);
    expect(players).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(players).toHaveLength(1);
  });

  it('propagates cancellation through nested sequence and parallel branches', async () => {
    const scope = setup();
    const later = vi.fn();
    const result = scope.run(async (m) => {
      await Promise.all([
        fade(m, a),
        (async () => {
          await move(m, b);
          await fade(m, b);
          later();
        })(),
      ]);
      later();
    });
    scope.cancel();

    await expect(result).resolves.toMatchObject({ status: 'cancelled' });
    await flush();
    expect(players).toHaveLength(2);
    expect(players.every((p) => p.cancelled)).toBe(true);
    expect(later).not.toHaveBeenCalled();
  });

  it('cancels siblings and reports interrupted when one child is cancelled externally', async () => {
    const scope = setup();
    const result = scope.run((m) => Promise.all([fade(m, a), fade(m, b)]));
    players[0].cancel();

    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'interrupted' });
    expect(players[1].cancelled).toBe(true);
  });

  it('fails, and cancels siblings, when a branch throws', async () => {
    const scope = setup();
    const boom = new Error('boom');
    const result = scope.run((m) => Promise.all([fade(m, a), Promise.reject(boom)]));

    await expect(result).resolves.toEqual({ status: 'failed', error: boom });
    expect(players[0].cancelled).toBe(true);
  });

  it('lets the body catch a rejected wait() and animate the failure', async () => {
    const scope = setup();
    const result = scope.run(async (m) => {
      try {
        await m.wait(Promise.reject(new Error('save failed')));
      } catch {
        await fade(m, a);
      }
    });
    await flush();
    expect(players).toHaveLength(1);
    players[0].finish();
    await expect(result).resolves.toMatchObject({ status: 'completed' });

    const uncaught = await scope.run((m) => m.wait(Promise.reject(new Error('save failed'))));
    expect(uncaught.status).toBe('failed');
  });

  it('discards late application work through wait()', async () => {
    const scope = setup();
    let respond!: (value: string) => void;
    const apply = vi.fn();
    const result = scope.run(async (m) => {
      apply(await m.wait(new Promise<string>((resolve) => (respond = resolve))));
    });
    scope.cancel();
    respond('stale');

    await expect(result).resolves.toMatchObject({ status: 'cancelled' });
    await flush();
    expect(apply).not.toHaveBeenCalled();
  });

  it('resolves a cancelled run even if the body awaits something else, and aborts the signal', async () => {
    const scope = setup();
    let signal!: AbortSignal;
    const result = scope.run((m) => {
      signal = m.signal;
      return new Promise<void>(() => undefined);
    });
    scope.cancel();

    await expect(result).resolves.toMatchObject({ status: 'cancelled' });
    expect(signal.aborted).toBe(true);
  });

  it('offsets stagger delays from the first, last and centre target', async () => {
    const scope = setup();
    const c = document.body.appendChild(document.createElement('div'));
    for (const from of ['first', 'last', 'center'] as const) {
      void scope.run((m) => m.stagger([a, b, c], { opacity: [0, 1] }, { each: 40, from }));
    }
    expect(players.map((p) => p.delay)).toEqual([0, 40, 80, 80, 40, 0, 40, 0, 40]);
    c.remove();
  });

  it('rejects an infinite step instead of blocking the barrier', async () => {
    const scope = setup();
    const result = await scope.run((m) =>
      m.animate(a, { rotate: [0, 360] }, { iterations: Infinity }),
    );
    expect(result.status).toBe('failed');
    const looped = await scope.run((m) =>
      m.animate(a, { rotate: [0, 360] }, { transition: { repeat: Infinity } }),
    );
    expect(looped.status).toBe('failed');
    expect(players).toHaveLength(0);
  });

  it('is interrupted by a missing or detached target', async () => {
    const scope = setup();
    await expect(scope.run((m) => m.animate(undefined, { opacity: [0, 1] }))).resolves.toEqual({
      status: 'cancelled',
      reason: 'interrupted',
    });
    const result = scope.run((m) => m.animate(new ElementRef(a), { opacity: [0, 1] }));
    a.remove();
    players[0].finish();
    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'interrupted' });
  });

  it('lets independent properties of one element coexist across scopes', async () => {
    const first = setup();
    const second = TestBed.runInInjectionContext(() => injectMotionScope());
    const one = first.run((m) => fade(m, a));
    const two = second.run((m) => move(m, a));
    expect(players.some((p) => p.cancelled)).toBe(false);
    players.forEach((p) => p.finish());
    await expect(one).resolves.toMatchObject({ status: 'completed' });
    await expect(two).resolves.toMatchObject({ status: 'completed' });
  });

  it('hands a property to the newest writer and interrupts the previous run', async () => {
    const first = setup();
    const second = TestBed.runInInjectionContext(() => injectMotionScope());
    const one = first.run((m) => move(m, a));
    const two = second.run((m) => move(m, a));

    await expect(one).resolves.toEqual({ status: 'cancelled', reason: 'interrupted' });
    expect(players[0].cancelled).toBe(true);
    players[1].finish();
    await expect(two).resolves.toMatchObject({ status: 'completed' });
  });

  it('gives drag, set() and clear() every channel of the element, not only the latest', async () => {
    const scope = setup();
    const result = scope.run((m) => Promise.all([move(m, a), fade(m, a)]));
    cancelActivePlayer(a);

    await expect(result).resolves.toEqual({ status: 'cancelled', reason: 'interrupted' });
    expect(players.every((p) => p.cancelled)).toBe(true);
  });

  it.each([
    ['disabled', { disabled: true }, false],
    ['reduced motion', {}, true],
  ])('completes logically without visual delays under %s', async (_name, config, reduced) => {
    vi.useFakeTimers();
    const scope = setup(config);
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const result = await scope.run(async (m) => {
      await fade(m, a);
      await m.delay('10s');
      await m.stagger([a, b], { opacity: [0, 1] }, { each: '1s' });
    });
    expect(result).toMatchObject({ status: 'completed', motionSkipped: true });
    expect(vi.getTimerCount()).toBe(0);
    vi.unstubAllGlobals();
  });

  it('creates no browser work on the server', async () => {
    vi.useFakeTimers();
    const scope = setup({}, 'server');
    const result = await scope.run(async (m) => {
      await m.delay('10s');
      await m.animate(undefined, { opacity: [0, 1] });
    });
    expect(result).toMatchObject({ status: 'completed', motionSkipped: true });
    expect(vi.getTimerCount()).toBe(0);
    expect(players).toHaveLength(0);
  });

  it('stays stable over repeated runs', async () => {
    const scope = setup();
    for (let i = 0; i < 100; i += 1) {
      const result = scope.run((m) => fade(m, a));
      if (i % 2 === 0) players.at(-1)!.finish();
      else scope.cancel();
      await expect(result).resolves.toMatchObject({
        status: i % 2 === 0 ? 'completed' : 'cancelled',
      });
    }
    expect(players).toHaveLength(100);
  });
});
