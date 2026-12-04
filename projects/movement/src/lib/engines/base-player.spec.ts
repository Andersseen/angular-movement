import { vi } from 'vitest';
import { BaseAnimationPlayer } from './base-player';

/** Minimal stand-in for a WAAPI `Animation`, with the finish listener captured. */
function makeAnimation(overrides: Partial<Animation> & { playState?: string } = {}): Animation & {
  fireFinish: () => void;
  fireCancel: () => void;
  listenerOptions: AddEventListenerOptions | undefined;
} {
  let finishListener: (() => void) | null = null;
  let cancelListener: (() => void) | null = null;
  let listenerOptions: AddEventListenerOptions | undefined;

  const animation = {
    playState: 'running',
    currentTime: 0,
    play: vi.fn(),
    pause: vi.fn(),
    cancel: vi.fn(),
    commitStyles: vi.fn(),
    addEventListener: vi.fn((event: string, listener: () => void, options?: unknown) => {
      if (event === 'finish') {
        finishListener = listener;
        listenerOptions = options as AddEventListenerOptions;
      }
      if (event === 'cancel') cancelListener = listener;
    }),
    fireFinish: () => finishListener?.(),
    fireCancel: () => cancelListener?.(),
    get listenerOptions() {
      return listenerOptions;
    },
    ...overrides,
  };

  return animation as unknown as Animation & {
    fireFinish: () => void;
    fireCancel: () => void;
    listenerOptions: AddEventListenerOptions | undefined;
  };
}

/** Concrete subclass so the abstract base can be exercised directly. */
class TestPlayer extends BaseAnimationPlayer {
  constructor(
    animation: Animation | null,
    onDone?: () => void,
    passOnDoneToAttach = true,
    commit = true,
  ) {
    super();
    this.attachAnimation(animation, passOnDoneToAttach ? onDone : undefined, commit);
  }
}

/** Subclass that routes onDone through the constructor promise instead of attachAnimation. */
class ConstructorOnDonePlayer extends BaseAnimationPlayer {
  constructor(animation: Animation | null, onDone?: () => void) {
    super(onDone);
    this.attachAnimation(animation);
  }
}

describe('BaseAnimationPlayer', () => {
  it('resolves `finished` and calls onDone immediately when there is no animation', async () => {
    const onDone = vi.fn();
    const player = new TestPlayer(null, onDone);

    await expect(player.finished).resolves.toBeUndefined();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('commits styles, cancels and resolves when the animation finishes', async () => {
    const onDone = vi.fn();
    const animation = makeAnimation();
    const player = new TestPlayer(animation, onDone);

    expect(onDone).not.toHaveBeenCalled();

    animation.fireFinish();
    await player.finished;

    // commitStyles before cancel — cancelling first would discard the final frame.
    expect(animation.commitStyles).toHaveBeenCalledTimes(1);
    expect(animation.cancel).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('resolves `finished` when the underlying animation is cancelled by someone else', async () => {
    const onDone = vi.fn();
    const animation = makeAnimation();
    const player = new TestPlayer(animation, onDone);

    // e.g. a skipped View Transition removing its pseudo-elements, or getAnimations().cancel().
    animation.fireCancel();

    await expect(player.finished).resolves.toBeUndefined();
    // Cancellation is not completion — same as calling cancel() on the player.
    expect(onDone).not.toHaveBeenCalled();
    expect(animation.commitStyles).not.toHaveBeenCalled();
  });

  it('never rejects `finished`, whichever way the animation ends', async () => {
    const finishing = makeAnimation();
    const finishedPlayer = new TestPlayer(finishing);
    const cancelledPlayer = new TestPlayer(makeAnimation());
    const external = makeAnimation();
    const externallyCancelled = new TestPlayer(external);

    finishing.fireFinish();
    cancelledPlayer.cancel();
    external.fireCancel();

    await expect(
      Promise.all([
        finishedPlayer.finished,
        cancelledPlayer.finished,
        externallyCancelled.finished,
      ]),
    ).resolves.toEqual([undefined, undefined, undefined]);
  });

  it('skips commitStyles/cancel on finish when commit is disabled (pseudo-elements)', async () => {
    const onDone = vi.fn();
    const animation = makeAnimation();
    const player = new TestPlayer(animation, onDone, true, false);

    animation.fireFinish();
    await player.finished;

    expect(animation.commitStyles).not.toHaveBeenCalled();
    expect(animation.cancel).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('registers the finish listener as once, so it cannot fire twice', () => {
    const animation = makeAnimation();
    new TestPlayer(animation);

    expect(animation.addEventListener).toHaveBeenCalledWith(
      'finish',
      expect.any(Function),
      expect.objectContaining({ once: true }),
    );
  });

  it('tolerates engines that do not implement commitStyles', async () => {
    const animation = makeAnimation({ commitStyles: undefined });
    const player = new TestPlayer(animation);

    expect(() => animation.fireFinish()).not.toThrow();
    await expect(player.finished).resolves.toBeUndefined();
    expect(animation.cancel).toHaveBeenCalledTimes(1);
  });

  describe('when commitStyles throws (target not rendered)', () => {
    /** What Chromium throws for a `display: none` target or ancestor. */
    const notRendered = () => {
      throw new DOMException(
        "Failed to execute 'commitStyles' on 'Animation': Target element is not rendered.",
        'InvalidStateError',
      );
    };

    function hiddenAnimation(frames: Keyframe[], timing: EffectTiming = {}) {
      const target = document.createElement('div');
      const effect = {
        target,
        pseudoElement: null,
        getKeyframes: () => frames.map((frame, i) => ({ computedOffset: i, ...frame })),
        getTiming: () => ({ iterations: 1, direction: 'normal', ...timing }),
      };
      const animation = makeAnimation({
        commitStyles: vi.fn(notRendered),
        effect: effect as unknown as KeyframeEffect,
      });
      return { animation, target };
    }

    it('still cancels, resolves `finished` and calls onDone', async () => {
      const onDone = vi.fn();
      const { animation } = hiddenAnimation([{ opacity: '0' }, { opacity: '1' }]);
      const player = new TestPlayer(animation, onDone);

      expect(() => animation.fireFinish()).not.toThrow();

      await expect(player.finished).resolves.toBeUndefined();
      expect(animation.cancel).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('resolves onDone routed through the constructor promise too', async () => {
      const onDone = vi.fn();
      const { animation } = hiddenAnimation([{ opacity: '0' }, { opacity: '1' }]);
      const player = new ConstructorOnDonePlayer(animation, onDone);

      animation.fireFinish();
      await player.finished;
      await Promise.resolve();

      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('writes the end keyframe inline so the element is in its final state when shown', async () => {
      const { animation, target } = hiddenAnimation([
        { opacity: '0', translate: '-24px 0', '--glow': '0', easing: 'ease-out' },
        { opacity: '1', translate: '0px 0px', '--glow': '1' },
      ]);
      new TestPlayer(animation);

      animation.fireFinish();

      expect(target.style.opacity).toBe('1');
      expect(target.style.getPropertyValue('translate')).toBe('0px 0px');
      expect(target.style.getPropertyValue('--glow')).toBe('1');
      expect(target.getAttribute('style')).not.toContain('offset');
    });

    it.each<[EffectTiming, string]>([
      [{ direction: 'reverse' }, '0'],
      [{ direction: 'alternate', iterations: 2 }, '0'],
      [{ direction: 'alternate', iterations: 3 }, '1'],
      [{ direction: 'alternate-reverse', iterations: 1 }, '0'],
      [{ direction: 'alternate-reverse', iterations: 2 }, '1'],
    ])('picks the keyframe playback ends on (%o → opacity %s)', (timing, expected) => {
      const { animation, target } = hiddenAnimation([{ opacity: '0' }, { opacity: '1' }], timing);
      new TestPlayer(animation);

      animation.fireFinish();

      expect(target.style.opacity).toBe(expected);
    });

    it('survives an effect that cannot be read', async () => {
      const onDone = vi.fn();
      const animation = makeAnimation({
        commitStyles: vi.fn(notRendered),
        effect: {
          target: document.createElement('div'),
          getKeyframes: () => {
            throw new Error('detached');
          },
        } as unknown as KeyframeEffect,
      });
      const player = new TestPlayer(animation, onDone);

      expect(() => animation.fireFinish()).not.toThrow();
      await expect(player.finished).resolves.toBeUndefined();
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('survives an animation with no effect', async () => {
      const animation = makeAnimation({ commitStyles: vi.fn(notRendered), effect: null });
      const player = new TestPlayer(animation);

      expect(() => animation.fireFinish()).not.toThrow();
      await expect(player.finished).resolves.toBeUndefined();
    });
  });

  it('supports onDone passed through the constructor promise', async () => {
    const onDone = vi.fn();
    const animation = makeAnimation();
    const player = new ConstructorOnDonePlayer(animation, onDone);

    animation.fireFinish();
    await player.finished;
    // The promise callback is queued as a microtask.
    await Promise.resolve();

    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('delegates play and pause to the animation', () => {
    const animation = makeAnimation();
    const player = new TestPlayer(animation);

    player.play();
    player.pause();

    expect(animation.play).toHaveBeenCalledTimes(1);
    expect(animation.pause).toHaveBeenCalledTimes(1);
  });

  it('play, pause and cancel are safe with no animation attached', async () => {
    const player = new TestPlayer(null);

    expect(() => {
      player.play();
      player.pause();
      player.cancel();
    }).not.toThrow();

    await expect(player.finished).resolves.toBeUndefined();
  });

  it('cancel stops a running animation and resolves finished', async () => {
    const animation = makeAnimation({ playState: 'running' });
    const player = new TestPlayer(animation);

    player.cancel();

    expect(animation.cancel).toHaveBeenCalledTimes(1);
    await expect(player.finished).resolves.toBeUndefined();
  });

  it('cancel does not re-cancel an already idle animation but still resolves', async () => {
    const animation = makeAnimation({ playState: 'idle' });
    const player = new TestPlayer(animation);

    player.cancel();

    expect(animation.cancel).not.toHaveBeenCalled();
    await expect(player.finished).resolves.toBeUndefined();
  });

  it('cancelling twice is harmless', async () => {
    const animation = makeAnimation();
    const player = new TestPlayer(animation);

    player.cancel();
    player.cancel();

    await expect(player.finished).resolves.toBeUndefined();
  });

  it('reads and writes currentTime through the animation', () => {
    const animation = makeAnimation({ currentTime: 120 });
    const player = new TestPlayer(animation);

    expect(player.currentTime).toBe(120);

    player.currentTime = 400;
    expect(animation.currentTime).toBe(400);
  });

  it('reports currentTime 0 and ignores writes when there is no animation', () => {
    const player = new TestPlayer(null);

    expect(player.currentTime).toBe(0);
    expect(() => (player.currentTime = 250)).not.toThrow();
    expect(player.currentTime).toBe(0);
  });

  it('reports currentTime 0 when the animation reports null', () => {
    const animation = makeAnimation({ currentTime: null });
    const player = new TestPlayer(animation);

    expect(player.currentTime).toBe(0);
  });
});

describe('BaseAnimationPlayer outcome marker', () => {
  it('marks a cancelled player, from either side, and not a finished one', () => {
    const finished = makeAnimation();
    const done = new TestPlayer(finished);
    finished.fireFinish();
    finished.fireCancel();
    done.cancel();
    expect(done.cancelled).toBe(false);

    const own = new TestPlayer(makeAnimation());
    own.cancel();
    expect(own.cancelled).toBe(true);

    const external = makeAnimation();
    const other = new TestPlayer(external);
    external.fireCancel();
    expect(other.cancelled).toBe(true);
  });
});

describe('BaseAnimationPlayer start-frame commit guard', () => {
  function play(committed: string) {
    const element = document.createElement('div');
    const animation = makeAnimation({
      commitStyles: vi.fn(() => (element.style.opacity = committed)),
      effect: {
        target: element,
        pseudoElement: null,
        getTiming: () => ({}),
        getKeyframes: () => [{ opacity: '0' }, { opacity: '1' }],
      } as unknown as AnimationEffect,
    });
    new TestPlayer(animation);
    animation.fireFinish();
    return element.style.opacity;
  }

  it('replaces a commit that wrote the first keyframe, and leaves a correct one alone', () => {
    expect(play('0')).toBe('1');
    expect(play('1')).toBe('1');
    expect(play('0.5')).toBe('0.5');
  });
});
