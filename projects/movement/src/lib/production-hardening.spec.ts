import { Component, signal, Type, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MoveAnimator } from './engines/move-animator.service';
import { MOVEMENT_DIRECTIVES } from './movement';
import { MovementConfigInput, provideMovement } from './providers/provide-movement';
import { SmoothScrollService } from './scroll/smooth-scroll.service';

/**
 * Spec 029: the runtime half of the independent audit (AM01, AM03, AM07) and the defects found next
 * to it. Every case here failed on 1.8.0.
 */

interface FakeAnimation {
  timing: KeyframeAnimationOptions;
  cancel: ReturnType<typeof vi.fn>;
  emit(type: 'finish' | 'cancel'): void;
}

let started: FakeAnimation[] = [];
let reduced = false;
let preferenceListeners = new Set<() => void>();
let intersect: ((isIntersecting: boolean) => void)[] = [];
let observing = 0;
const originalAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');

const macrotask = () => new Promise((resolve) => setTimeout(resolve, 0));

function setReduced(value: boolean): void {
  reduced = value;
  for (const listener of preferenceListeners) listener();
}

beforeEach(() => {
  started = [];
  reduced = false;
  preferenceListeners = new Set();
  intersect = [];
  observing = 0;

  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: (_frames: Keyframe[], timing: KeyframeAnimationOptions) => {
      const listeners = new Map<string, (() => void)[]>();
      const animation = {
        timing,
        playState: 'running',
        currentTime: 0,
        play: vi.fn(),
        pause: vi.fn(),
        commitStyles: vi.fn(),
        cancel: vi.fn(() => (animation.playState = 'idle')),
        addEventListener: (type: string, listener: () => void) =>
          listeners.set(type, [...(listeners.get(type) ?? []), listener]),
        emit: (type: string) => listeners.get(type)?.forEach((listener) => listener()),
      };
      started.push(animation);
      return animation;
    },
  });

  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return reduced;
    },
    addEventListener: (_type: string, listener: () => void) => preferenceListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      preferenceListeners.delete(listener),
  }));

  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        intersect.push((isIntersecting) => callback([{ isIntersecting }]));
      }
      observe() {
        observing += 1;
      }
      disconnect() {
        observing -= 1;
      }
    },
  );
});

afterEach(() => {
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
  if (originalAnimate) Object.defineProperty(HTMLElement.prototype, 'animate', originalAnimate);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

interface Host<T> {
  value: WritableSignal<T>;
}

/** Renders `template`, whose bindings read `value()`. */
function render<T>(
  template: string,
  value?: T,
  config: MovementConfigInput = {},
): { fixture: ComponentFixture<Host<T>>; el: HTMLElement; value: WritableSignal<T> } {
  const bound = signal(value as T);
  // Called as a function: the templates here are test data, not literals the compiler can read.
  const HostComponent = Component({
    selector: 'move-hardening-host',
    template,
    imports: [...MOVEMENT_DIRECTIVES],
  })(
    class {
      value = bound;
    },
  ) as Type<Host<T>>;

  TestBed.configureTestingModule({ providers: [provideMovement(config)] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement.firstElementChild as HTMLElement, value: bound };
}

describe('the provideMovement({ disabled: true }) kill switch', () => {
  const disabled = { disabled: true };

  it.each([
    ['moveScroll', `<div [moveScroll]="{ y: [0, 10] }">x</div>`],
    ['moveParallax', `<div [moveParallax]="0.3">x</div>`],
  ])('%s creates no player and observes nothing', (_name, template) => {
    render(template, undefined, disabled);
    expect(started).toHaveLength(0);
    expect(observing).toBe(0);
  });

  it.each([
    ['moveInView', `<div moveInView="fade-up">x</div>`],
    ['repeating moveInView', `<div moveInView="fade-up" [moveInViewOnce]="false">x</div>`],
    ['moveText', `<div moveText="fade-up">x</div>`],
  ])('%s never hides content that is waiting to be seen', async (_name, template) => {
    const { el } = render(template, undefined, disabled);
    await macrotask();
    expect(el.outerHTML).not.toContain('opacity: 0');

    for (const isIntersecting of [true, false]) {
      intersect.forEach((notify) => notify(isIntersecting));
      expect(el.outerHTML).not.toContain('opacity: 0');
    }
    expect(started).toHaveLength(0);
  });

  it.each([
    ['moveEnter', `<div moveEnter="fade-up" [moveDisabled]="value()">x</div>`],
    ['move', `<div move="fade-up" [moveDisabled]="value()">x</div>`],
    ['moveLoop', `<div moveLoop="pulse" [moveDisabled]="value()">x</div>`],
    [
      'moveVariants',
      `<div [moveVariants]="{ a: { opacity: 1 } }" moveVariant="a" [moveDisabled]="value()">x</div>`,
    ],
  ])('%s: moveDisabled="false" does not switch motion back on', async (_name, template) => {
    render(template, false, disabled);
    await macrotask();
    expect(started).toHaveLength(0);
  });

  it('beats { disabled: false } on MoveAnimator.animate()', () => {
    const { el } = render('<div>x</div>', undefined, disabled);
    const animator = TestBed.inject(MoveAnimator);
    expect(animator.animate(el, { opacity: [0, 1] }, { disabled: false })).toBeNull();
    expect(el.style.opacity).toBe('1');
  });

  it('applies the whileDrag lift at once, with no frame loop', () => {
    const { el } = render(
      `<div moveDrag [moveDragThreshold]="0" [moveWhileDrag]="{ scale: [1, 1.2] }">x</div>`,
      undefined,
      disabled,
    );
    const press = Object.assign(new Event('pointerdown'), {
      button: 0,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    });
    el.dispatchEvent(press);
    expect(el.style.transform).toContain('scale(1.2');
  });

  it('leaves the page to native scrolling, and scrollTo() still navigates', () => {
    TestBed.configureTestingModule({ providers: [provideMovement(disabled)] });
    const service = TestBed.inject(SmoothScrollService);
    const element = document.createElement('div');
    service.init({ element });
    expect(service.isActive).toBe(false);
    service.scrollTo(300);
    expect(element.scrollTop).toBe(300);
  });
});

describe('a reduced-motion preference that changes while the app runs', () => {
  it('stops an endless loop at once and starts it again when it is turned off', () => {
    const { fixture } = render(`<div moveLoop="pulse">x</div>`);
    expect(started).toHaveLength(1);

    setReduced(true);
    fixture.detectChanges();
    expect(started[0].cancel).toHaveBeenCalled();
    expect(started).toHaveLength(1);

    setReduced(false);
    fixture.detectChanges();
    expect(started).toHaveLength(2);
  });

  it.each([
    ['moveScroll', `<div [moveScroll]="{ y: [0, 10] }">x</div>`],
    ['moveParallax', `<div [moveParallax]="0.3">x</div>`],
  ])('%s stops tracking the scroll and resumes', (_name, template) => {
    const { fixture } = render(template);
    expect(observing).toBe(1);

    setReduced(true);
    fixture.detectChanges();
    expect(started.at(-1)!.cancel).toHaveBeenCalled();
    expect(observing).toBe(0);

    const before = started.length;
    setReduced(false);
    fixture.detectChanges();
    expect(started.length).toBeGreaterThan(before);
    expect(observing).toBe(1);
  });

  it('moveVariants reads it for every transition, not once at construction', () => {
    const { fixture, el, value } = render(
      `<div [moveVariants]="{ a: { opacity: 1 }, b: { opacity: 0.2 } }" [moveVariant]="value()">x</div>`,
      'a',
    );
    const before = started.length;
    setReduced(true);
    value.set('b');
    fixture.detectChanges();
    expect(started).toHaveLength(before);
    expect(el.style.opacity).toBe('0.2');
  });

  it('text still waiting to be seen appears without animating', async () => {
    const { el } = render(`<p moveText="fade-up">Hi</p>`);
    await macrotask();
    setReduced(true);
    intersect.forEach((notify) => notify(true));
    expect(started).toHaveLength(0);
    expect(el.outerHTML).not.toContain('opacity: 0');
  });

  it('scrollTo() jumps instead of doing nothing', () => {
    reduced = true;
    TestBed.configureTestingModule({ providers: [provideMovement()] });
    const service = TestBed.inject(SmoothScrollService);
    const element = document.createElement('div');
    service.init({ element });
    service.scrollTo(300);
    expect(element.scrollTop).toBe(300);
  });

  it('removes its one media-query listener with the application', () => {
    render(`<div moveLoop="pulse">x</div><div moveLoop="pulse">y</div>`);
    expect(preferenceListeners.size).toBe(1);
    TestBed.resetTestingModule();
    expect(preferenceListeners.size).toBe(0);
  });
});

describe('gesture styles when motion turns off mid-gesture', () => {
  it.each([
    ['moveWhileHover', 'pointerenter', 'pointerleave'],
    ['moveWhileTap', 'pointerdown', 'pointerup'],
    ['moveWhileFocus', 'focusin', 'focusout'],
  ])('%s releases what it left inline', (selector, begin, end) => {
    const { el } = render(`<button [${selector}]="{ opacity: [1, 0.5] }">x</button>`);
    el.dispatchEvent(new Event(begin));
    expect(started).toHaveLength(1);
    el.style.opacity = '0.5'; // what commitStyles() writes when the gesture animation finishes
    started[0].emit('finish');

    setReduced(true);
    el.dispatchEvent(new Event(end));
    expect(el.style.opacity).toBe('');
    expect(started).toHaveLength(1);
  });
});

describe('lifecycle', () => {
  it.each([
    ['move', `<div move="fade-up">x</div>`],
    ['moveEnter', `<div moveEnter="fade-up">x</div>`],
    [
      'moveAnimation',
      `<div [moveAnimation]="{ initial: { opacity: 0 }, animate: { opacity: 1 } }">x</div>`,
    ],
  ])('%s starts nothing on a host destroyed in the same tick', async (_name, template) => {
    render(template).fixture.destroy();
    await macrotask();
    expect(started).toHaveLength(0);
  });

  it('onDone waits for every easing group, and runs once', async () => {
    const { el } = render('<div>x</div>');
    const onDone = vi.fn();
    const transition = {
      opacity: { duration: 100, easing: 'linear' },
      x: { duration: 900, easing: 'ease-in' },
    };
    const animator = TestBed.inject(MoveAnimator);
    animator.animate(el, { opacity: [0, 1], x: [0, 10] }, { onDone, transition });
    expect(started).toHaveLength(2);

    started[0].emit('finish');
    await macrotask();
    expect(onDone).not.toHaveBeenCalled();

    started[1].emit('finish');
    await macrotask();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('onDone is not called when a grouped animation is cancelled', async () => {
    const { el } = render('<div>x</div>');
    const onDone = vi.fn();
    const transition = { opacity: { easing: 'linear' }, x: { easing: 'ease-in' } };
    const animator = TestBed.inject(MoveAnimator);
    const controls = animator.animate(el, { opacity: [0, 1], x: [0, 9] }, { onDone, transition });
    controls!.cancel();
    await controls!.finished;
    await macrotask();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('moveParallax follows a changed speed', () => {
    const { fixture, value } = render(`<div [moveParallax]="value()">x</div>`, 0.2);
    const before = started.length;
    value.set(0.6);
    fixture.detectChanges();
    expect(started).toHaveLength(before + 1);
    expect(started[before - 1].cancel).toHaveBeenCalled();
  });

  it('*movePresenceFor renders, moves and removes repeated items', async () => {
    const { fixture, value } = render(`<i *movePresenceFor="let item of value()">{{ item }}</i>`, [
      'a',
    ]);
    const show = async (items: string[]) => {
      value.set(items);
      fixture.detectChanges();
      await macrotask();
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).textContent;
    };
    expect(await show(['a', 'a'])).toBe('aa');
    expect(await show(['b', 'a', 'a'])).toBe('baa');
    expect(await show(['a', 'b'])).toBe('ab');
    expect(await show([])).toBe('');
  });
});

describe('moveText keeps the author content (AM01, AM07)', () => {
  const copyOf = (el: Element) => el.querySelector('[data-move-text-label]')?.textContent ?? null;

  it.each([
    ['a paragraph with aria-label', `<p aria-label="Custom" moveText>Body text</p>`],
    ['a paragraph with aria-labelledby', `<p aria-labelledby="t" moveText>Body text</p>`],
    ['a named region', `<div role="region" aria-label="News" moveText>Body text</div>`],
    ['a named group', `<div role="group" aria-labelledby="t" moveText>Body text</div>`],
    ['a generic role', `<div role="generic" aria-label="Custom" moveText>Body text</div>`],
    ['an empty aria-label', `<h2 aria-label="" moveText>Body text</h2>`],
    [
      'an unnamed region (a name would make it a landmark)',
      `<p role="region" moveText>Body text</p>`,
    ],
    ['an unnamed note', `<p role="note" moveText>Body text</p>`],
  ])('%s still exposes its text', async (_name, template) => {
    const { el } = render(template);
    const label = el.getAttribute('aria-label');
    await macrotask();
    expect(copyOf(el)).toBe('Body text');
    expect(el.getAttribute('aria-label')).toBe(label);
  });

  it('restores the very same nodes on destroy', async () => {
    const { fixture, el } = render(`<p moveText>Hello <a href="/x">link</a></p>`);
    const link = el.querySelector('a');
    await macrotask();
    expect(el.querySelector('a')).toBeNull();

    fixture.destroy();
    expect(el.innerHTML).toBe('Hello <a href="/x">link</a>');
    expect(el.querySelector('a')).toBe(link);
  });

  it('keeps one copy across repeated input changes and removes its own label', async () => {
    const { fixture, el, value } = render(
      `<p [moveText]="value()">Hello</p><h2 [moveText]="value()">Title</h2>`,
      'fade-up',
    );
    const heading = el.nextElementSibling!;
    for (const preset of ['fade-down', 'zoom-in', 'fade-up']) {
      value.set(preset);
      fixture.detectChanges();
      await macrotask();
      expect(el.querySelectorAll('[data-move-text-label]')).toHaveLength(1);
      expect(copyOf(el)).toBe('Hello');
      expect(heading.getAttribute('aria-label')).toBe('Title');
    }
    fixture.destroy();
    expect(heading.hasAttribute('aria-label')).toBe(false);
  });

  it.each([
    'Crème brûlée',
    '👨‍👩‍👧 ok',
    'नमस्ते दुनिया',
    'مرحبا بالعالم',
    '日本語 テキスト',
    'e\u0301te\u0301',
  ])('exposes %s unchanged', async (text) => {
    const { el } = render(`<p moveText>${text}</p>`);
    await macrotask();
    expect(copyOf(el)).toBe(text);
    const visible = [...el.childNodes]
      .filter((node) => !(node as Element).hasAttribute?.('data-move-text-label'))
      .map((node) => node.textContent)
      .join('');
    expect(visible).toBe(text);
  });

  it('leaves an empty host empty', async () => {
    const { el } = render(`<p moveText></p>`);
    await macrotask();
    expect(el.innerHTML).toBe('');
  });
});
