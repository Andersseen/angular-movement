import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MoveDragDirective, MoveDragEvent } from './move-drag.directive';
import { MoveAnimator } from '../engines/move-animator.service';
import { provideMovement, MovementConfigInput } from '../providers/provide-movement';

@Component({
  selector: 'move-release-host',
  template: `<div
    moveDrag
    [moveDragMomentum]="true"
    [moveSpring]="{ dampingRatio: 1, response: 0.4 }"
    (moveDragStart)="starts = starts + 1"
    (moveDragEnd)="end = $event"
  >
    <span>child</span>
  </div>`,
  imports: [MoveDragDirective],
})
class ReleaseHost {
  starts = 0;
  end: MoveDragEvent | null = null;
}

@Component({
  selector: 'move-authored-host',
  template: `<div moveDrag="x" style="touch-action: pinch-zoom; user-select: text">x</div>`,
  imports: [MoveDragDirective],
})
class AuthoredHost {}

@Component({
  selector: 'move-axis-x-host',
  template: `<div moveDrag="x">x</div>`,
  imports: [MoveDragDirective],
})
class XHost {}

/** Cancels by id: Angular's own scheduler cancels its frames through the same stubs. */
function fakeFrames() {
  let queue = new Map<number, FrameRequestCallback>();
  let id = 0;
  let time = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(++id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => queue.delete(handle));
  return {
    step() {
      const current = [...queue.values()];
      queue = new Map();
      time += 1000 / 60;
      current.forEach((cb) => cb(time));
    },
    get pending() {
      return queue.size;
    },
  };
}

function fire(el: HTMLElement, type: string, x: number, time: number, y = 0): void {
  const event = new PointerEvent(type, {
    bubbles: true,
    button: 0,
    pointerId: 1,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, 'timeStamp', { value: time });
  el.dispatchEvent(event);
}

const translateX = (el: HTMLElement) =>
  Number(/translate\((-?[\d.e-]+)px/.exec(el.style.transform)?.[1] ?? 0);

function mount<T>(host: Type<T>, config: MovementConfigInput = {}) {
  TestBed.configureTestingModule({ imports: [host], providers: [provideMovement(config)] });
  const fixture = TestBed.createComponent(host);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  TestBed.tick();
  return {
    el: fixture.nativeElement.querySelector('div') as HTMLElement,
    component: fixture.componentInstance,
  };
}

describe('MoveDragDirective release (spec 028)', () => {
  let frames: ReturnType<typeof fakeFrames>;

  beforeEach(() => {
    HTMLElement.prototype.setPointerCapture ??= vi.fn();
    HTMLElement.prototype.releasePointerCapture ??= vi.fn();
    frames = fakeFrames();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  /** 500 px/s for 100 ms, released on the last move. */
  function flick(el: HTMLElement): void {
    fire(el, 'pointerdown', 0, 1000);
    for (let i = 1; i <= 10; i += 1) fire(el, 'pointermove', i * 5, 1000 + i * 10);
    fire(el, 'pointerup', 50, 1101);
  }

  it('reports the pointer velocity and keeps moving at it', () => {
    const { el, component } = mount(ReleaseHost);
    flick(el);

    expect(component.end!.velocityX).toBeCloseTo(500, 0);
    frames.step();
    frames.step();
    const speed = (translateX(el) - 50) / (2 / 60);
    expect(speed).toBeGreaterThan(500 * 0.85);
    expect(speed).toBeLessThan(500 * 1.15);
  });

  it('does not fling after a pause', () => {
    const { el, component } = mount(ReleaseHost);
    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 50, 1020);
    fire(el, 'pointerup', 50, 1620);

    expect(component.end!.velocityX).toBe(0);
    expect(frames.pending).toBe(0);
    expect(translateX(el)).toBe(50);
  });

  it.each(['pointercancel', 'lostpointercapture'])('does not fling on %s', (type) => {
    const { el } = mount(ReleaseHost);
    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 50, 1020);
    fire(el, type, 50, 1021);

    expect(frames.pending).toBe(0);
    expect(translateX(el)).toBe(50);
  });

  it('ignores a child losing its implicit capture', () => {
    const { el } = mount(ReleaseHost);
    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 20, 1010);
    fire(el.querySelector('span')!, 'lostpointercapture', 20, 1011);
    fire(el, 'pointermove', 40, 1020);

    expect(translateX(el)).toBe(40);
  });

  it('leaves a tap alone', () => {
    const { el, component } = mount(ReleaseHost);
    const capture = vi.spyOn(el, 'setPointerCapture');
    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 2, 1010);
    fire(el, 'pointerup', 2, 1020);
    fire(el, 'pointermove', 40, 1030);

    expect(component.starts).toBe(0);
    expect(capture).not.toHaveBeenCalled();
    expect(el.style.transform).toBe('');
  });

  it('starts from a move that left the host before it was captured', () => {
    const { el } = mount(ReleaseHost);
    fire(el, 'pointerdown', 0, 1000);
    fire(document.body, 'pointermove', 30, 1010);

    expect(translateX(el)).toBe(30);
  });

  it('catches a releasing element where it is, with no threshold', () => {
    const { el, component } = mount(ReleaseHost);
    flick(el);
    frames.step();
    const at = translateX(el);

    fire(el, 'pointerdown', 500, 2000);

    expect(component.starts).toBe(2);
    expect(translateX(el)).toBeCloseTo(at, 5);
    expect(frames.pending).toBe(0);
  });

  it('is cancelled by MoveAnimator.set()', () => {
    const { el } = mount(ReleaseHost);
    flick(el);
    TestBed.inject(MoveAnimator).set(el, { opacity: 1 });

    expect(frames.pending).toBe(0);
  });

  it('takes over from where MoveAnimator put it, keeping the same origin', () => {
    const { el } = mount(ReleaseHost);
    el.animate = vi.fn(
      () => ({ addEventListener: vi.fn(), cancel: vi.fn(), playState: 'running' }) as never,
    );
    TestBed.inject(MoveAnimator).animate(el, { x: 200 }, { disabled: true });

    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 10, 1010);

    expect(translateX(el)).toBe(210);
  });

  it('lands at once when movement is disabled', () => {
    const { el } = mount(ReleaseHost, { disabled: true });
    flick(el);

    expect(frames.pending).toBe(0);
    expect(translateX(el)).toBeCloseTo(140, 0);
  });

  it('lands on the next frame when reduced motion turns on mid-release', () => {
    let reduce = false;
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      get matches() {
        return reduce;
      },
    }));
    const { el } = mount(ReleaseHost);
    flick(el);
    frames.step();
    reduce = true;
    frames.step();

    expect(frames.pending).toBe(0);
    expect(translateX(el)).toBeCloseTo(140, 0);
  });

  it('allows the other axis to scroll before any gesture', () => {
    const { el } = mount(XHost);
    expect(el.style.touchAction).toBe('pan-y');
  });

  it('keeps authored touch-action and restores authored user-select', () => {
    const { el } = mount(AuthoredHost);
    expect(el.style.touchAction).toBe('pinch-zoom');

    fire(el, 'pointerdown', 0, 1000);
    fire(el, 'pointermove', 30, 1010);
    fire(el, 'pointerup', 30, 1020);

    expect(el.style.touchAction).toBe('pinch-zoom');
    expect(el.style.userSelect).toBe('text');
  });
});
