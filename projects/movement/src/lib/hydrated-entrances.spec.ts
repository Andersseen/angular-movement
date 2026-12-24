import {
  Component,
  createComponent,
  type DirectiveWithBindings,
  EnvironmentInjector,
  inputBinding,
  signal,
  type Type,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { MoveAnimateDirective } from './directives/move-animate.directive';
import { MoveAnimationDirective } from './directives/move-animation.directive';
import { MoveEnterDirective } from './directives/move-enter.directive';
import { MoveInViewDirective } from './directives/move-in-view.directive';
import { MoveTextDirective } from './directives/move-text.directive';
import { AnimationEngine } from './engines/animation-engine.service';
import { provideMovement } from './providers/provide-movement';

@Component({ selector: 'move-test-painted', template: '<ng-content />' })
class Painted {}

/**
 * The decisions of spec 032 without a server: Angular adopts an element that was already in the page.
 * Real hydration is covered by `scripts/validate-consumer-runtime.mjs`.
 */
describe('hydratedEntrances', () => {
  let see: (entry: { isIntersecting: boolean; top: number }) => void;
  let painted: HTMLElement;
  let play: MockInstance<AnimationEngine['play']>;

  function start(hydratedEntrances: 'play' | 'skip' | undefined): void {
    TestBed.configureTestingModule({
      providers: [provideMovement(hydratedEntrances ? { hydratedEntrances } : {})],
    });
    play = vi.spyOn(TestBed.inject(AnimationEngine), 'play');
  }

  /** Puts `type` on `host` with one input, and waits for its deferred start. */
  async function attach(
    host: HTMLElement,
    type: Type<unknown>,
    input: string,
    value: () => unknown,
  ): Promise<() => Promise<void>> {
    const directive: DirectiveWithBindings<unknown> = {
      type,
      bindings: [inputBinding(input, value)],
    };
    const ref = createComponent(Painted, {
      environmentInjector: TestBed.inject(EnvironmentInjector),
      hostElement: host,
      projectableNodes: [[document.createTextNode('Text')]],
      directives: [directive],
    });
    const settle = async () => {
      ref.changeDetectorRef.detectChanges();
      TestBed.tick();
      await Promise.resolve();
    };
    await settle();
    return settle;
  }

  /** Whether each entrance played so far was animated. */
  const animated = () => play.mock.calls.map((call) => !call[2]?.disabled);

  beforeEach(() => {
    painted = document.body.appendChild(document.createElement('move-test-painted'));
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          see = ({ isIntersecting, top }) =>
            callback([
              {
                isIntersecting,
                target: painted,
                boundingClientRect: { top, bottom: top + 10, left: 0, right: 10 },
              },
            ]);
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800);
  });

  afterEach(() => {
    painted.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  for (const [type, input] of [
    [MoveEnterDirective, 'moveEnter'],
    [MoveAnimateDirective, 'move'],
  ] as const) {
    it(`${input}: goes to its end state on a painted element only`, async () => {
      start('skip');
      await attach(painted, type, input, () => 'fade-up');
      expect(animated()).toEqual([false]);
      await attach(document.createElement('move-test-painted'), type, input, () => 'fade-up');
      expect(animated()).toEqual([false, true]);
    });

    it(`${input}: plays by default`, async () => {
      start(undefined);
      await attach(painted, type, input, () => 'fade-up');
      expect(animated()).toEqual([true]);
    });
  }

  it('moveAnimation: takes the first state as it is and animates the next ones', async () => {
    start('skip');
    const x = signal(0);
    const settle = await attach(painted, MoveAnimationDirective, 'moveAnimation', () => ({
      initial: { x: -40 },
      animate: { x: x() },
    }));
    x.set(40);
    await settle();
    expect(animated()).toEqual([false, true]);
  });

  it('moveAnimation: without an initial state, the first change animates', async () => {
    start('skip');
    const x = signal(0);
    const settle = await attach(painted, MoveAnimationDirective, 'moveAnimation', () => ({
      animate: { x: x() },
    }));
    expect(animated()).toEqual([]);
    x.set(40);
    await settle();
    expect(animated()).toEqual([true]);
  });

  it('moveInView: what is on screen stays, even outside the margin', async () => {
    start('skip');
    await attach(painted, MoveInViewDirective, 'moveInView', () => 'fade-up');
    expect(painted.style.opacity).toBe('');
    see({ isIntersecting: false, top: 20 });
    expect(animated()).toEqual([false]);
    see({ isIntersecting: true, top: 20 });
    expect(animated()).toEqual([false]);
  });

  it('moveInView: what is further down is hidden there and enters when reached', async () => {
    start('skip');
    await attach(painted, MoveInViewDirective, 'moveInView', () => 'fade-up');
    see({ isIntersecting: false, top: 2000 });
    expect(painted.style.opacity).toBe('0');
    see({ isIntersecting: true, top: 500 });
    expect(animated()).toEqual([true]);
  });

  it('moveText: text on screen is not even split; further down it is, and enters', async () => {
    start('skip');
    await attach(painted, MoveTextDirective, 'moveText', () => 'fade-up');
    see({ isIntersecting: true, top: 20 });
    expect(painted.innerHTML).toBe('Text');

    TestBed.resetTestingModule();
    start('skip');
    await attach(painted, MoveTextDirective, 'moveText', () => 'fade-up');
    see({ isIntersecting: false, top: 2000 });
    expect(painted.querySelectorAll('[style*="opacity: 0"]').length).toBe(4);
    see({ isIntersecting: true, top: 500 });
    expect(animated()).toEqual([true, true, true, true]);
  });
});
