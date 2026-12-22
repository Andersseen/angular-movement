import { Component, DestroyRef, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MoveTapDirective } from './directives/move-tap.directive';
import { MoveEnterDirective } from './directives/move-enter.directive';
import { AnimationEngine } from './engines/animation-engine.service';
import { MoveAnimator } from './engines/move-animator.service';
import { SpringPlayer } from './engines/spring-player';
import { resolveSpringParams } from './engines/spring-step';
import { validateSpring } from './directives/move-animation.utils';
import { moveSpringValue } from './values/move-values';
import { provideMovement, MovementConfigInput } from './providers/provide-movement';

/** Records every `element.animate()` call; `currentTime` is settable by the test. */
function fakeAnimate(el: Element) {
  const calls: { keyframes: Keyframe[]; options: KeyframeAnimationOptions }[] = [];
  const animations: { currentTime: number }[] = [];
  (el as HTMLElement).animate = vi.fn((keyframes, options) => {
    calls.push({
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
    });
    const animation = {
      currentTime: 0,
      playState: 'running',
      addEventListener: vi.fn(),
      cancel: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      finished: new Promise(() => undefined),
    };
    animations.push(animation);
    return animation as unknown as Animation;
  });
  return { calls, animations };
}

const yOf = (frame: Keyframe) =>
  Number(
    /(?:translate\([^,]+, )(-?[\d.e-]+)px/.exec(String(frame['transform'] ?? ''))?.[1] ??
      String(frame['translate'] ?? '0px 0px')
        .split(' ')[1]
        .replace('px', ''),
  );

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function configure(config: MovementConfigInput = {}) {
  TestBed.configureTestingModule({ providers: [provideMovement(config)] });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  TestBed.resetTestingModule();
  document.body.innerHTML = '';
});

describe('designer spring parameters', () => {
  const defaults = { stiffness: 100, damping: 10, mass: 1 };

  it('converts ratio 1 / response 0.4', () => {
    const params = resolveSpringParams({ dampingRatio: 1, response: 0.4 }, defaults, 't');
    expect(params.stiffness).toBeCloseTo(246.74, 1);
    expect(params.damping).toBeCloseTo(31.42, 1);
  });

  it('derives a missing half from the default spring', () => {
    const params = resolveSpringParams({ response: 0.4 }, defaults, 't');
    expect(params.damping / (2 * Math.sqrt(params.stiffness))).toBeCloseTo(0.5, 5);
  });

  it('wins over stiffness and damping', () => {
    const mixed = { dampingRatio: 1, response: 0.4, stiffness: 10, damping: 1 };
    expect(resolveSpringParams(mixed, defaults, 't').stiffness).toBeCloseTo(246.74, 1);
  });

  it('survives directive validation', () => {
    expect(validateSpring({ dampingRatio: 1, response: 0.4, restThreshold: 0.01 })).toEqual({
      dampingRatio: 1,
      response: 0.4,
      restThreshold: 0.01,
    });
  });
});

describe('restThreshold', () => {
  const run = (restThreshold?: number) => {
    const el = document.createElement('div');
    const fake = fakeAnimate(el);
    new SpringPlayer(el, { x: [0, 100] }, { stiffness: 247, damping: 31.4, restThreshold }, 0);
    return fake.calls[0].keyframes;
  };

  it('rests earlier when asked, ending on the same value', () => {
    const normal = run();
    const early = run(0.01);
    expect(early.length).toBeLessThan(normal.length * 0.75);
    expect(early.at(-1)).toEqual(normal.at(-1));
  });
});

describe('MoveAnimator target-only animate', () => {
  function element(transform: string) {
    configure();
    const el = document.createElement('div');
    el.style.transform = transform;
    document.body.appendChild(el);
    return { el, fake: fakeAnimate(el), animator: TestBed.inject(MoveAnimator) };
  }

  it('starts from the rendered value and ends on the absolute target', () => {
    const { el, fake, animator } = element('translate(10px, 300px)');
    animator.animate(el, { y: 0 }, { duration: 100 });

    const { keyframes } = fake.calls[0];
    expect(yOf(keyframes[0])).toBe(300);
    expect(yOf(keyframes.at(-1)!)).toBe(0);
    expect(String(keyframes.at(-1)!['transform'])).toContain('translate(10px');
  });

  it('keeps the velocity of the spring it interrupts', () => {
    const { el, fake, animator } = element('translate(0px, 300px)');
    const spring = { dampingRatio: 1, response: 0.4 };
    animator.animate(el, { y: 0 }, { spring });
    const first = fake.calls[0].keyframes;
    fake.animations[0].currentTime = (1000 / 60) * 6;
    const speed = yOf(first[7]) - yOf(first[6]);
    // jsdom does not apply the running animation to computed style; stand in for it.
    el.style.transform = `translate(0px, ${yOf(first[6])}px)`;

    animator.animate(el, { y: 300 }, { spring });
    const second = fake.calls[1].keyframes;

    expect(yOf(second[0])).toBeCloseTo(yOf(first[6]), 1);
    // Still travelling the old way on the first frame after turning round.
    expect(speed).toBeLessThan(0);
    expect(yOf(second[1]) - yOf(second[0])).toBeLessThan(0);
  });

  it('commits the target when disabled', () => {
    const { el, fake, animator } = element('translate(0px, 300px)');
    expect(animator.animate(el, { y: 0 }, { disabled: true })).toBeNull();
    expect(fake.calls).toHaveLength(0);
    expect(el.style.transform).not.toContain('300px');
  });
});

describe('moveSpringValue takeover', () => {
  function setup(config: MovementConfigInput = {}, initial = 0) {
    configure(config);
    // Cancel by id: Angular's own scheduler cancels its frames through the same stubs.
    let queue = new Map<number, FrameRequestCallback>();
    let id = 0;
    let time = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queue.set(++id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => queue.delete(handle));
    const source = signal(initial);
    const value = TestBed.runInInjectionContext(() => {
      inject(DestroyRef);
      return moveSpringValue(source);
    });
    TestBed.tick();
    const step = () => {
      const current = [...queue.values()];
      queue = new Map();
      time += 1000 / 60;
      current.forEach((cb) => cb(time));
    };
    return { source, value, step, pending: () => queue.size };
  }

  it('follows jump() one to one without frames', () => {
    const { value, pending } = setup();
    value.jump(120);
    expect(value()).toBe(120);
    expect(pending()).toBe(0);
  });

  it('releases with a velocity and can be grabbed mid-flight', () => {
    const { value, step, pending } = setup({}, 100);
    value.setVelocity(800);
    step();
    expect(value()).toBeGreaterThan(105);

    const at = value();
    value.jump(at);
    expect(value()).toBe(at);
    expect(pending()).toBe(0);
  });

  it('springs from a jumped position when the source changes', () => {
    const { source, value, step } = setup();
    value.jump(100);
    source.set(200);
    TestBed.tick();
    step();
    expect(value()).toBeGreaterThan(100);
    expect(value()).toBeLessThan(110);
  });

  it('lands on the target when disabled', () => {
    const { value, pending } = setup({ disabled: true });
    value.jump(100);
    value.setVelocity(800);
    expect(value()).toBe(0);
    expect(pending()).toBe(0);
  });
});

describe('moveWhileTap keyboard', () => {
  @Component({
    selector: 'move-key-host',
    template: `<button moveWhileTap>b</button><a href="#x" moveWhileTap>a</a>
      <div moveWhileTap tabindex="0">d</div>`,
    imports: [MoveTapDirective],
  })
  class Host {}

  function mount() {
    configure();
    const play = vi.spyOn(TestBed.inject(AnimationEngine), 'play').mockReturnValue(null);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const key = (selector: string, type: string, init: KeyboardEventInit) => {
      const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
      root.querySelector(selector)!.dispatchEvent(event);
      return event;
    };
    return { play, key, root };
  }

  it('presses on Enter and Space and releases on keyup, never preventing default', () => {
    const { play, key } = mount();
    for (const name of ['Enter', ' ']) {
      play.mockClear();
      const down = key('button', 'keydown', { key: name });
      key('button', 'keydown', { key: name, repeat: true });
      key('button', 'keyup', { key: name });
      expect(play).toHaveBeenCalledTimes(2);
      expect(down.defaultPrevented).toBe(false);
    }
  });

  it('releases on blur', () => {
    const { play, key, root } = mount();
    key('button', 'keydown', { key: 'Enter' });
    root.querySelector('button')!.dispatchEvent(new FocusEvent('blur'));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('only presses where the key activates the element', () => {
    const { play, key } = mount();
    key('a', 'keydown', { key: ' ' });
    key('div', 'keydown', { key: 'Enter' });
    expect(play).not.toHaveBeenCalled();
    key('a', 'keydown', { key: 'Enter' });
    expect(play).toHaveBeenCalledTimes(1);
  });
});

describe("reducedMotion: 'fade'", () => {
  @Component({
    selector: 'move-fade-host',
    template: `<div moveEnter="slide-up">x</div>`,
    imports: [MoveEnterDirective],
  })
  class Host {}

  async function enter(config: MovementConfigInput) {
    stubReducedMotion(true);
    configure(config);
    const play = vi.spyOn(TestBed.inject(AnimationEngine), 'play').mockReturnValue(null);
    TestBed.createComponent(Host).detectChanges();
    await Promise.resolve();
    return play.mock.calls[0];
  }

  it('fades for 150 ms with movement already at its end', async () => {
    const [, frames, options] = await enter({ reducedMotion: 'fade' });
    expect(options!.config!.duration).toBe(150);
    expect(options!.disabled).toBeFalsy();
    expect(frames['opacity']![0]).toBe(0);
    for (const [key, values] of Object.entries(frames)) {
      if (key !== 'opacity') expect(values![0]).toBe(values![1]);
    }
  });

  it('stays instant by default', async () => {
    const [, , options] = await enter({});
    expect(options!.disabled).toBe(true);
  });

  it('stays instant when movement is disabled', async () => {
    const [, , options] = await enter({ reducedMotion: 'fade', disabled: true });
    expect(options!.disabled).toBe(true);
  });
});
