import { Component, DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { MoveStaggerDirective } from './move-stagger.directive';
import { MoveInViewDirective } from './move-in-view.directive';
import { provideMovement } from '../providers/provide-movement';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';

@Component({
  template: `<div [moveInView]="'fade-up'" [moveInViewOnce]="true">In View</div>`,
  imports: [MoveInViewDirective],
})
class TestHostComponent {}

describe('MoveInViewDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let debugElement: DebugElement;
  let engine: AnimationEngine;
  let playSpy: ReturnType<typeof vi.spyOn>;
  let capturedCallback: IntersectionObserverCallback;
  let mockObserve: ReturnType<typeof vi.fn>;
  let mockDisconnect: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    capturedCallback = () => {
      //no-op
    };
    mockObserve = vi.fn();
    mockDisconnect = vi.fn();

    // Use a class-based mock so `new IntersectionObserver(...)` works correctly
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        capturedCallback = cb;
      }
      observe = mockObserve;
      disconnect = mockDisconnect;
    }

    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideMovement()],
    });
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    debugElement = fixture.debugElement.query(By.directive(MoveInViewDirective));
    engine = TestBed.inject(AnimationEngine);
    playSpy = vi.spyOn(engine, 'play').mockReturnValue(null as unknown as AnimationControls);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('should create and attach the directive', () => {
    expect(debugElement).toBeTruthy();
  });

  it('creates an IntersectionObserver and starts observing the host element', () => {
    expect(mockObserve).toHaveBeenCalledWith(debugElement.nativeElement);
  });

  it('sets initial invisible styles on the host before intersection', () => {
    // fade-up initial state: opacity 0
    expect(debugElement.nativeElement.style.opacity).toBe('0');
  });

  it('plays animation when the element enters the viewport', () => {
    capturedCallback(
      [{ isIntersecting: true, target: debugElement.nativeElement } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('disconnects the observer after animation when moveInViewOnce is true', () => {
    capturedCallback(
      [{ isIntersecting: true, target: debugElement.nativeElement } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it('does not play animation twice for the same intersection (once guard)', () => {
    const entry = {
      isIntersecting: true,
      target: debugElement.nativeElement,
    } as IntersectionObserverEntry;

    capturedCallback([entry], {} as IntersectionObserver);
    capturedCallback([entry], {} as IntersectionObserver); // second call should be ignored
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('does not play animation when not intersecting', () => {
    capturedCallback(
      [
        {
          isIntersecting: false,
          target: debugElement.nativeElement,
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('cleans up observer on destroy', () => {
    fixture.destroy();
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it('passes disabled through to the engine when MOVEMENT_CONFIG.disabled is true', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideMovement({ disabled: true })],
    });
    const disabledFixture = TestBed.createComponent(TestHostComponent);
    disabledFixture.detectChanges();

    const disabledEngine = TestBed.inject(AnimationEngine);
    const disabledPlaySpy = vi
      .spyOn(disabledEngine, 'play')
      .mockReturnValue(null as unknown as AnimationControls);

    capturedCallback(
      [
        {
          isIntersecting: true,
          target: disabledFixture.debugElement.nativeElement,
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );

    expect(disabledPlaySpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ disabled: true }),
    );
  });
});

describe('MoveInViewDirective inside moveStagger', () => {
  @Component({
    template: `
      <ul moveStagger moveStaggerStep="80ms">
        <li moveInView="fade-up" moveDelay="10ms" [moveInViewOnce]="false">A</li>
        <li moveInView="fade-up" moveDelay="10ms" [moveInViewOnce]="false">B</li>
      </ul>
    `,
    imports: [MoveInViewDirective, MoveStaggerDirective],
  })
  class ListHost {}

  let see: ((isIntersecting: boolean) => void)[];
  let frames: FrameRequestCallback[];

  function render() {
    see = [];
    frames = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          see.push((isIntersecting) =>
            callback([{ isIntersecting } as IntersectionObserverEntry], this as never),
          );
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    TestBed.configureTestingModule({ imports: [ListHost], providers: [provideMovement()] });
    const fixture = TestBed.createComponent(ListHost);
    fixture.detectChanges();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
    const play = vi
      .spyOn(TestBed.inject(AnimationEngine), 'play')
      .mockReturnValue(null as unknown as AnimationControls);
    const nextFrame = () => frames.splice(0).forEach((frame) => frame(0));
    const delays = () => play.mock.calls.map((call) => call[2]?.config?.delay);
    return { fixture, nextFrame, delays };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('orders a group by the DOM, whichever child is reported first', () => {
    const { nextFrame, delays } = render();
    see[1](true);
    see[0](true);
    expect(delays()).toEqual([]);
    nextFrame();
    expect(delays()).toEqual([10, 90]);
  });

  it('starts a new group for a child that appears later', () => {
    const { nextFrame, delays } = render();
    see[0](true);
    nextFrame();
    see[1](true);
    nextFrame();
    expect(delays()).toEqual([10, 10]);
  });

  it('withdraws a child that leaves the viewport, or is destroyed, before its group plays', () => {
    const { fixture, nextFrame, delays } = render();
    see[0](true);
    see[1](true);
    see[0](false);
    nextFrame();
    expect(delays()).toEqual([10]);

    see[0](true);
    fixture.destroy();
    nextFrame();
    expect(delays()).toEqual([10]);
  });
});
