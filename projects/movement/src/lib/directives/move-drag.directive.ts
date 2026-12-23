import {
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  PLATFORM_ID,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { MoveKeyframes, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';

import {
  booleanAttribute,
  numberAttribute,
  prefersReducedMotion,
  validateDragElastic,
} from './move-animation.utils';
import { AnimationControls } from '../engines/animation-controls';
import {
  applyComposedTransform,
  formatTransform,
  readRenderedTransform,
  readTransformState,
  TransformState,
} from '../engines/transform-state';
import { toAngle, toFactor } from '../engines/css-value';
import {
  cancelActivePlayer,
  hasActivePlayer,
  registerActivePlayer,
  VelocitySource,
} from '../engines/active-player-registry';
import { externallyPositioned } from '../engines/externally-positioned';
import { resolveSpringParams, SpringParams, SpringState, stepSpring } from '../engines/spring-step';

/**
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export type MoveDragConstraints =
  { top?: number; right?: number; bottom?: number; left?: number } | HTMLElement;

/**
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export type MoveDragAxis = boolean | '' | 'x' | 'y';

/**
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export interface MoveDragSnapPoint {
  x: number;
  y: number;
}

/** The transform channels `whileDrag` may drive. Translate stays owned by the drag itself. */
interface DragGesture {
  scaleX: number;
  scaleY: number;
  rotate: number;
}

const NO_GESTURE: DragGesture = { scaleX: 1, scaleY: 1, rotate: 0 };

const RELEASE_SPRING: SpringParams = { stiffness: 500, damping: 30, mass: 1 };
/** How much recent pointer history the release velocity is measured over, in ms. */
const VELOCITY_WINDOW = 100;
/** `moveDragMomentum` projects this many ms of the release velocity. */
const MOMENTUM_MS = 180;
const SUBSTEPS = 8;

interface Sample {
  time: number;
  x: number;
  y: number;
}

type ReleaseChannel = 'x' | 'y' | keyof DragGesture;

function readTransformStateDefault(): TransformState {
  return {
    translateX: 0,
    translateY: 0,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
    rotateX: 0,
    rotateY: 0,
  };
}

/**
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
export interface MoveDragEvent {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  pointerEvent: PointerEvent;
  /** Pointer velocity over the last 100 ms, in px/s; 0 after a pause or a cancelled gesture. */
  velocityX: number;
  velocityY: number;
}

/**
 * Makes the element draggable with pointer events, with optional axis lock, constraints, snap
 * points and momentum.
 *
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
@Directive({
  selector: '[moveDrag]',
  host: {
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel($event)',
    '(lostpointercapture)': 'onLostCapture($event)',
  },
})
export class MoveDragDirective implements OnDestroy {
  readonly moveDrag = input<MoveDragAxis, unknown>(true, {
    transform: (value) => {
      if (value === '' || value === true) return true;
      if (value === false || value === 'false') return false;
      if (value === 'x' || value === 'y') return value;
      return true;
    },
  });
  readonly moveDragConstraints = input<MoveDragConstraints | undefined>(undefined);
  readonly moveDragElastic = input<number, unknown>(0.5, { transform: numberAttribute });
  readonly moveDragMomentum = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly moveDragSnapToOrigin = input<boolean, unknown>(false, { transform: booleanAttribute });
  /** Pointer travel, in px, before a press becomes a drag. Under it the click goes through. */
  readonly moveDragThreshold = input<number, unknown>(3, { transform: numberAttribute });
  readonly moveDragSnapPoints = input<readonly MoveDragSnapPoint[] | undefined>(undefined);
  readonly moveSpring = input<MoveSpring | undefined>(undefined);
  /**
   * State held while a drag is active, e.g. `{ scale: [1, 1.05] }` — the "lift the card" gesture.
   * Only transform channels are supported; the drag owns translate.
   */
  readonly moveWhileDrag = input<MoveKeyframes | undefined>(undefined);

  readonly moveDragStart = output<MoveDragEvent>();
  readonly moveDragMove = output<MoveDragEvent>();
  readonly moveDragEnd = output<MoveDragEvent>();

  readonly #documentRef = inject(DOCUMENT);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly #defaults = inject(MOVEMENT_CONFIG);

  #isDragging = false;
  #pointerId: number | null = null;
  #startX = 0;
  #startY = 0;
  /** Pressed, but not yet past the threshold. */
  #pending: { pointerId: number; x: number; y: number } | null = null;
  #samples: Sample[] = [];
  /** Release velocity in px/ms. */
  #velocityX = 0;
  #velocityY = 0;
  #userSelect = '';
  /** What this directive last wrote to `touch-action`; `null` when it wrote nothing. */
  #touchAction: string | null = null;
  #hasOrigin = false;

  /**
   * The drag's own translation, relative to {@link #origin}. This is the only place the drag's
   * displacement is stored: the element's inline `transform` is always rewritten from
   * `#origin` + this, never read back as a base, so a displacement cannot be counted twice.
   */
  #_x = 0;
  #_y = 0;
  /** The element's transform with the drag's contribution removed (the consumer's own transform). */
  #origin: TransformState = readTransformStateDefault();
  /** True from the moment a release animation starts until it settles or is superseded. */
  #releasing = false;
  /** Identifies the latest release, so a superseded one cannot write after a newer interaction. */
  #releaseToken = 0;

  #dragBounds: { top?: number; right?: number; bottom?: number; left?: number } | null = null;
  #player: AnimationControls | null = null;
  #releaseRaf: number | null = null;

  #gesture: DragGesture = { ...NO_GESTURE };
  #gestureRaf: number | null = null;

  constructor() {
    // Set before any gesture: a browser decides whether a touch scrolls when the finger lands.
    effect(() => {
      const axis = this.moveDrag();
      if (!this.#isBrowser) return;
      this.#applyTouchAction(axis);
      if (!this.#hasOrigin) {
        // The consumer's own transform, before anything has moved the element.
        this.#origin = readTransformState(this.#host.nativeElement);
        this.#hasOrigin = true;
      }
    });
  }

  #applyTouchAction(axis: MoveDragAxis): void {
    const el = this.#host.nativeElement as HTMLElement;
    if (this.#touchAction === null) {
      // An authored value wins, inline or from a stylesheet.
      const computed = this.#documentRef.defaultView?.getComputedStyle?.(el).touchAction;
      if (el.style.touchAction || (computed && computed !== 'auto')) return;
    } else if (el.style.touchAction !== this.#touchAction) {
      return;
    }
    const next = axis === false ? '' : axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none';
    el.style.touchAction = next;
    this.#touchAction = next || null;
  }

  onPointerDown(e: PointerEvent) {
    if (this.moveDrag() === false || e.button !== 0 || this.#isDragging || this.#pending) return;
    this.#samples = [];
    this.#velocityX = 0;
    this.#velocityY = 0;
    this.#sample(e);

    // Catching a releasing element takes hold at once; otherwise wait for the threshold, so that
    // a tap stays a tap.
    const threshold = this.moveDragThreshold();
    const el = this.#host.nativeElement;
    const inFlight = this.#releasing || (externallyPositioned.has(el) && hasActivePlayer(el));
    if (inFlight || !(threshold > 0)) {
      this.#beginDrag(e, e.clientX, e.clientY);
      return;
    }

    this.#pending = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    this.#listenOutside(true);
  }

  onPointerMove(e: PointerEvent) {
    if (this.#pending) {
      this.#checkThreshold(e);
      return;
    }
    if (!this.#isDragging || e.pointerId !== this.#pointerId) return;
    if (!this.#host.nativeElement.isConnected) {
      this.onPointerCancel(e);
      return;
    }

    this.#sample(e);

    const previousX = this.#_x;
    const previousY = this.#_y;

    this.#_x = this.#resolveAxisValue(e.clientX - this.#startX, 'x');
    this.#_y = this.#resolveAxisValue(e.clientY - this.#startY, 'y');

    this.applyTransform();
    this.moveDragMove.emit(this.#createDragEvent(e, this.#_x - previousX, this.#_y - previousY));
  }

  onPointerUp(e: PointerEvent) {
    this.#endDrag(e, false);
  }

  /** A gesture the browser took away never flings. */
  onPointerCancel(e: PointerEvent) {
    this.#endDrag(e, true);
  }

  onLostCapture(e: PointerEvent) {
    // A child losing its implicit touch capture to the host bubbles here; that is not ours.
    if (e.target === this.#host.nativeElement) this.#endDrag(e, true);
  }

  /** Until the pointer is captured, a fast move or the release can land outside the host. */
  readonly #onOutside = (event: Event): void => {
    const e = event as PointerEvent;
    if (e.composedPath().includes(this.#host.nativeElement)) return;
    if (e.type === 'pointermove') this.#checkThreshold(e);
    else this.#endDrag(e, true);
  };

  #listenOutside(listen: boolean): void {
    for (const type of ['pointermove', 'pointerup', 'pointercancel']) {
      if (listen) this.#documentRef.addEventListener(type, this.#onOutside);
      else this.#documentRef.removeEventListener(type, this.#onOutside);
    }
  }

  #checkThreshold(e: PointerEvent): void {
    const pending = this.#pending;
    if (!pending || e.pointerId !== pending.pointerId) return;
    const dx = this.#resolveAxisValue(e.clientX - pending.x, 'x');
    const dy = this.#resolveAxisValue(e.clientY - pending.y, 'y');
    if (Math.hypot(dx, dy) < this.moveDragThreshold()) return;

    this.#pending = null;
    this.#listenOutside(false);
    this.#beginDrag(e, pending.x, pending.y);
    this.onPointerMove(e);
  }

  #beginDrag(e: PointerEvent, pressX: number, pressY: number): void {
    this.#isDragging = true;
    this.#pointerId = e.pointerId;
    const el = this.#host.nativeElement;
    if (typeof el.setPointerCapture === 'function') {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone
      }
    }

    // A release animation, or a `MoveAnimator` one, owns the visible position. Sample it *before*
    // cancelling: a cancelled WAAPI animation snaps back to the inline style.
    const external = externallyPositioned.has(el);
    externallyPositioned.delete(el);
    const live =
      this.#releasing || external
        ? (readRenderedTransform(el) ?? (external ? readTransformState(el) : null))
        : null;

    this.#stopRelease();
    this.#player?.cancel();
    // Preempt any in-flight hover/tap/focus/variants/layout animation on this element: without
    // this, a WAAPI animation still mid-flight at the instant a drag starts would later commit its
    // own final transform over whatever the drag wrote in the meantime, discarding drag movement.
    // Drag owns the transform exclusively from here on — see "Transform ownership and
    // composition" in ARCHITECTURE.md.
    cancelActivePlayer(el);
    this.#player = null;
    this.#releasing = false;
    this.#releaseToken += 1;

    // read bounds before we start mutating styles
    if (!live) {
      // At rest the inline transform is `origin + our displacement`; take the displacement back
      // out so the origin is the consumer's transform only.
      this.#origin = this.#deriveOrigin();
    }
    this.#dragBounds = this.resolveBounds();
    if (live) {
      // Continue from the visible position, expressed relative to the origin.
      this.#_x = this.#rawValue(live.translateX - this.#origin.translateX, 'x');
      this.#_y = this.#rawValue(live.translateY - this.#origin.translateY, 'y');
      this.#gesture = {
        scaleX: live.scaleX / (this.#origin.scaleX || 1),
        scaleY: live.scaleY / (this.#origin.scaleY || 1),
        rotate: live.rotate - this.#origin.rotate,
      };
    }

    // Re-assert the exact current position so nothing moves at press time.
    this.applyTransform();

    this.#startX = pressX - this.#_x;
    this.#startY = pressY - this.#_y;

    // Prevent text selection while dragging
    this.#userSelect = el.style.userSelect;
    el.style.userSelect = 'none';
    this.#tweenGesture(this.#resolveGestureTarget());
    this.moveDragStart.emit(this.#createDragEvent(e, 0, 0));
  }

  #endDrag(e: PointerEvent, cancelled: boolean): void {
    if (this.#pending?.pointerId === e.pointerId) {
      this.#pending = null;
      this.#listenOutside(false);
      return;
    }
    if (!this.#isDragging || e.pointerId !== this.#pointerId) return;
    this.#isDragging = false;
    const el = this.#host.nativeElement;
    if (typeof el.releasePointerCapture === 'function') {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // Element may already be detached
      }
    }
    this.#pointerId = null;
    this.#measureVelocity(e, cancelled);

    if (el.isConnected) {
      el.style.userSelect = this.#userSelect;
      const event = this.#createDragEvent(e, 0, 0);
      this.finishDrag(cancelled);
      this.moveDragEnd.emit(event);
    }
  }

  #sample(e: PointerEvent): void {
    const time = e.timeStamp || performance.now();
    this.#samples.push({ time, x: e.clientX, y: e.clientY });
    while (this.#samples.length > 2 && this.#samples[0].time < time - VELOCITY_WINDOW) {
      this.#samples.shift();
    }
  }

  /** Average over the last {@link VELOCITY_WINDOW} ms; a pointer that stopped has none. */
  #measureVelocity(e: PointerEvent, cancelled: boolean): void {
    const now = e.timeStamp || performance.now();
    const recent = this.#samples.filter((sample) => sample.time >= now - VELOCITY_WINDOW);
    const first = recent[0];
    const last = recent[recent.length - 1];
    const span = first && last ? last.time - first.time : 0;
    const moving = !cancelled && span > 0;
    this.#velocityX = moving ? this.#resolveAxisValue((last.x - first.x) / span, 'x') : 0;
    this.#velocityY = moving ? this.#resolveAxisValue((last.y - first.y) / span, 'y') : 0;
  }

  private resolveBounds() {
    const constraints = this.moveDragConstraints();
    if (!constraints) return null;

    if (constraints instanceof HTMLElement) {
      // Measure the element where it sits with no drag displacement: the bounds are expressed
      // relative to that position.
      const oldTransform = this.#host.nativeElement.style.transform;
      this.#host.nativeElement.style.transform = formatTransform(this.#origin);

      const elRect = this.#host.nativeElement.getBoundingClientRect();
      const containerRect = constraints.getBoundingClientRect();

      this.#host.nativeElement.style.transform = oldTransform;

      return {
        left: containerRect.left - elRect.left,
        right: containerRect.right - elRect.right,
        top: containerRect.top - elRect.top,
        bottom: containerRect.bottom - elRect.bottom,
      };
    }

    return constraints;
  }

  /**
   * The single transform write while a drag is active.
   *
   * The `whileDrag` channels ride along in the same composed write rather than going through the
   * engine, because the engine would become a second writer of `transform` and the two would
   * clobber each other every pointermove.
   */
  private applyTransform() {
    const { x, y } = this.#visiblePosition(this.#_x, this.#_y);
    applyComposedTransform(
      this.#host.nativeElement,
      {
        translateX: x,
        translateY: y,
        scaleX: this.#gesture.scaleX,
        scaleY: this.#gesture.scaleY,
        rotate: this.#gesture.rotate,
      },
      this.#origin,
    );
  }

  /** Final values of the `whileDrag` keyframes; anything absent stays at identity. */
  #resolveGestureTarget(): DragGesture {
    const frames = this.moveWhileDrag();
    if (!frames) return { ...NO_GESTURE };

    // The gesture is tweened in JavaScript, so a CSS expression falls back to the neutral value.
    const last = (key: 'scale' | 'scaleX' | 'scaleY' | 'rotate'): number | undefined => {
      const values = frames[key];
      if (!values || values.length === 0) return undefined;
      const value = values[values.length - 1];
      const resolved = key === 'rotate' ? toAngle(value, key) : toFactor(value, key);
      return typeof resolved === 'number' ? resolved : undefined;
    };

    const uniform = last('scale');

    return {
      scaleX: uniform ?? last('scaleX') ?? 1,
      scaleY: uniform ?? last('scaleY') ?? 1,
      rotate: last('rotate') ?? 0,
    };
  }

  #stopGestureTween(): void {
    if (this.#gestureRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.#gestureRaf);
    }
    this.#gestureRaf = null;
  }

  #tweenGesture(to: DragGesture): void {
    this.#stopGestureTween();

    const from = { ...this.#gesture };
    const unchanged =
      from.scaleX === to.scaleX && from.scaleY === to.scaleY && from.rotate === to.rotate;
    if (unchanged) return;

    const reduced = prefersReducedMotion(this.#documentRef);
    if (reduced || this.#defaults.disabled || typeof requestAnimationFrame !== 'function') {
      this.#gesture = { ...to };
      this.applyTransform();
      return;
    }

    const duration = Math.max(1, this.#defaults.duration);
    const start = performance.now();

    const tick = (now: number) => {
      const linear = Math.min(1, (now - start) / duration);
      // ease-out cubic: the lift should settle rather than arrive at full speed
      const p = 1 - Math.pow(1 - linear, 3);

      this.#gesture = {
        scaleX: from.scaleX + (to.scaleX - from.scaleX) * p,
        scaleY: from.scaleY + (to.scaleY - from.scaleY) * p,
        rotate: from.rotate + (to.rotate - from.rotate) * p,
      };
      this.applyTransform();

      this.#gestureRaf = linear < 1 ? requestAnimationFrame(tick) : null;
    };

    this.#gestureRaf = requestAnimationFrame(tick);
  }

  private finishDrag(cancelled: boolean) {
    // The release loop takes over every channel, so the pointer-down tween must stop writing.
    this.#stopGestureTween();

    const project = this.moveDragMomentum() && !cancelled ? MOMENTUM_MS : 0;
    const target = this.#resolveTarget(
      this.#_x + this.#velocityX * project,
      this.#_y + this.#velocityY * project,
    );
    const gesture = this.#gesture;
    const current = this.#visiblePosition(this.#_x, this.#_y);

    const movesBack = target.x !== this.#_x || target.y !== this.#_y;
    const releasesGesture = gesture.scaleX !== 1 || gesture.scaleY !== 1 || gesture.rotate !== 0;
    // Flicked while resting on an anchor: it leaves with the pointer's speed and comes back.
    const anchored = this.moveDragSnapToOrigin() || !!this.moveDragSnapPoints()?.length;
    const flicked = anchored && (this.#velocityX !== 0 || this.#velocityY !== 0);

    if (!movesBack && !releasesGesture && !flicked) return;

    // Settle the logical position first: a release that completes synchronously (reduced motion)
    // writes the final transform from it.
    this.#gesture = { ...NO_GESTURE };
    const moves = movesBack || flicked;
    if (moves) {
      this.#_x = target.x;
      this.#_y = target.y;
    }

    // Past a bound, the element moves at a fraction of the pointer's speed.
    const elastic = validateDragElastic(this.moveDragElastic());
    const damp = (visible: number, axis: 'x' | 'y') =>
      this.#clampToBounds(visible, axis) === visible ? 1 : elastic;

    this.#release(
      {
        x: current.x,
        y: current.y,
        scaleX: gesture.scaleX,
        scaleY: gesture.scaleY,
        rotate: gesture.rotate,
      },
      {
        x: moves ? target.x : current.x,
        y: moves ? target.y : current.y,
        ...NO_GESTURE,
      },
      {
        x: this.#velocityX * 1000 * damp(current.x, 'x'),
        y: this.#velocityY * 1000 * damp(current.y, 'y'),
      },
    );
  }

  /**
   * Runs the release as independent live springs, one per channel: each keeps its own velocity, and
   * the state can be read or caught at any frame.
   */
  #release(
    from: Record<ReleaseChannel, number>,
    to: Record<ReleaseChannel, number>,
    velocity: { x: number; y: number },
  ): void {
    const el = this.#host.nativeElement as HTMLElement;
    if (!el.isConnected) return;

    // The individual properties would add to `transform`; the drag writes only `transform`.
    el.style.translate = '';

    const token = (this.#releaseToken += 1);
    const channels = Object.keys(from) as ReleaseChannel[];
    const states = {} as Record<ReleaseChannel, SpringState>;
    for (const channel of channels) {
      const speed = channel === 'x' ? velocity.x : channel === 'y' ? velocity.y : 0;
      states[channel] = { position: from[channel], velocity: speed };
    }
    const params = resolveSpringParams(this.moveSpring() ?? {}, RELEASE_SPRING, 'moveDrag');

    const write = (values: Record<ReleaseChannel, number>) => {
      applyComposedTransform(
        el,
        {
          translateX: values.x,
          translateY: values.y,
          scaleX: values.scaleX,
          scaleY: values.scaleY,
          rotate: values.rotate,
        },
        this.#origin,
      );
    };

    const instant = () =>
      this.#defaults.disabled ||
      prefersReducedMotion(this.#documentRef) ||
      typeof requestAnimationFrame !== 'function';

    if (instant()) {
      write(to);
      return;
    }

    let done!: () => void;
    const finished = new Promise<void>((resolve) => (done = resolve));
    let lastTime: number | null = null;
    let elapsed = 0;

    const player: AnimationControls & VelocitySource = {
      finished,
      currentTime: 0,
      play: () => undefined,
      pause: () => undefined,
      cancel: () => {
        this.#stopRelease();
        this.#releasing = false;
        done();
      },
      channelVelocity: (key) =>
        states[(key === 'scale' ? 'scaleX' : key) as ReleaseChannel]?.velocity ?? 0,
    };

    const tick = (time: number) => {
      this.#releaseRaf = null;
      if (token !== this.#releaseToken) return;
      if (!el.isConnected) {
        player.cancel();
        return;
      }

      const dt =
        lastTime === null ? 1 / 60 : Math.min(0.04, Math.max(0.001, (time - lastTime) / 1000));
      lastTime = time;
      elapsed += dt * 1000;
      player.currentTime = elapsed;

      let resting = true;
      const values = {} as Record<ReleaseChannel, number>;
      for (const channel of channels) {
        const state = states[channel];
        // Sub-stepped: one Euler step per frame overshoots the pointer's speed just after release.
        for (let i = 0; i < SUBSTEPS; i += 1) {
          stepSpring(state, to[channel], params, dt / SUBSTEPS);
        }
        const fine = channel === 'scaleX' || channel === 'scaleY';
        const rest = fine ? 0.001 : 0.1;
        resting &&=
          Math.abs(to[channel] - state.position) < rest && Math.abs(state.velocity) < rest * 100;
        values[channel] = state.position;
      }

      if (resting || instant()) {
        write(to);
        this.#releasing = false;
        done();
        return;
      }

      write(values);
      this.#releaseRaf = requestAnimationFrame(tick);
    };

    this.#releasing = true;
    this.#player = player;
    registerActivePlayer(el, player);
    this.#releaseRaf = requestAnimationFrame(tick);
  }

  #stopRelease(): void {
    if (this.#releaseRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.#releaseRaf);
    }
    this.#releaseRaf = null;
  }

  /** The inverse of {@link #visiblePosition}, so catching an overshoot does not move anything. */
  #rawValue(visible: number, axis: 'x' | 'y'): number {
    const value = this.#resolveAxisValue(visible, axis);
    const bound = this.#clampToBounds(value, axis);
    const elastic = validateDragElastic(this.moveDragElastic());
    return bound === value || elastic === 0 ? value : bound + (value - bound) / elastic;
  }

  #resolveTarget(x: number, y: number): { x: number; y: number } {
    let targetX = this.#resolveAxisValue(x, 'x');
    let targetY = this.#resolveAxisValue(y, 'y');

    if (this.moveDragSnapToOrigin()) {
      targetX = this.#resolveAxisValue(0, 'x');
      targetY = this.#resolveAxisValue(0, 'y');
    } else {
      const snapPoint = this.#nearestSnapPoint(targetX, targetY);

      if (snapPoint) {
        targetX = snapPoint.x;
        targetY = snapPoint.y;
      }
    }

    if (this.#dragBounds) {
      targetX = this.#clampToBounds(targetX, 'x');
      targetY = this.#clampToBounds(targetY, 'y');
    }

    return { x: targetX, y: targetY };
  }

  #nearestSnapPoint(x: number, y: number): { x: number; y: number } | null {
    const snapPoints = this.moveDragSnapPoints();
    if (!snapPoints?.length) return null;

    let nearest: { x: number; y: number } | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const point of snapPoints) {
      const candidateX = this.#resolveAxisValue(point.x, 'x');
      const candidateY = this.#resolveAxisValue(point.y, 'y');
      const dx = candidateX - x;
      const dy = candidateY - y;
      const distance = dx * dx + dy * dy;

      if (distance < nearestDistance) {
        nearest = { x: candidateX, y: candidateY };
        nearestDistance = distance;
      }
    }

    return nearest;
  }

  #visiblePosition(x: number, y: number): { x: number; y: number } {
    if (!this.#dragBounds) return { x, y };

    const elastic = validateDragElastic(this.moveDragElastic());

    let visibleX = x;
    let visibleY = y;

    if (this.#dragBounds.left !== undefined && visibleX < this.#dragBounds.left) {
      visibleX = this.#dragBounds.left - (this.#dragBounds.left - visibleX) * elastic;
    } else if (this.#dragBounds.right !== undefined && visibleX > this.#dragBounds.right) {
      visibleX = this.#dragBounds.right + (visibleX - this.#dragBounds.right) * elastic;
    }

    if (this.#dragBounds.top !== undefined && visibleY < this.#dragBounds.top) {
      visibleY = this.#dragBounds.top - (this.#dragBounds.top - visibleY) * elastic;
    } else if (this.#dragBounds.bottom !== undefined && visibleY > this.#dragBounds.bottom) {
      visibleY = this.#dragBounds.bottom + (visibleY - this.#dragBounds.bottom) * elastic;
    }

    return { x: visibleX, y: visibleY };
  }

  #clampToBounds(value: number, axis: 'x' | 'y'): number {
    if (!this.#dragBounds) return value;

    const min = axis === 'x' ? this.#dragBounds.left : this.#dragBounds.top;
    const max = axis === 'x' ? this.#dragBounds.right : this.#dragBounds.bottom;

    if (min !== undefined && value < min) return min;
    if (max !== undefined && value > max) return max;
    return value;
  }

  #resolveAxisValue(value: number, axis: 'x' | 'y'): number {
    const drag = this.moveDrag();
    if (drag === 'x' && axis === 'y') return 0;
    if (drag === 'y' && axis === 'x') return 0;
    return value;
  }

  /**
   * Splits the element's current transform into the consumer's own part and the displacement the
   * drag has already written. Translation comes from the rendered matrix when available (exact,
   * and resolves units), the rest from the inline transform.
   */
  #deriveOrigin(): TransformState {
    const el = this.#host.nativeElement;
    const state = readTransformState(el);
    const rendered = readRenderedTransform(el);
    const embedded = this.#visiblePosition(this.#_x, this.#_y);

    return {
      ...state,
      translateX: (rendered?.translateX ?? state.translateX) - embedded.x,
      translateY: (rendered?.translateY ?? state.translateY) - embedded.y,
    };
  }

  #createDragEvent(e: PointerEvent, deltaX: number, deltaY: number): MoveDragEvent {
    return {
      x: this.#_x,
      y: this.#_y,
      deltaX,
      deltaY,
      pointerEvent: e,
      velocityX: this.#velocityX * 1000,
      velocityY: this.#velocityY * 1000,
    };
  }

  ngOnDestroy(): void {
    this.#stopGestureTween();
    this.#listenOutside(false);
    this.#pending = null;
    this.#releaseToken += 1;
    this.#player?.cancel();
    this.#stopRelease();
    const el = this.#host.nativeElement as HTMLElement;
    if (this.#pointerId !== null) {
      try {
        el.releasePointerCapture?.(this.#pointerId);
      } catch {
        // Element may already be detached
      }
      this.#pointerId = null;
      el.style.userSelect = this.#userSelect;
    }
    if (this.#touchAction !== null) el.style.touchAction = '';
  }
}
