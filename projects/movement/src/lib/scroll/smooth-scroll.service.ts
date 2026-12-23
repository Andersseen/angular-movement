import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { prefersReducedMotion } from '../directives/move-animation.utils';
import { movementWarn } from '../dev-warn';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';

const MOMENTUM_FRICTION = 0.92; // higher = more glide; lower = stops faster
const MOMENTUM_MIN_VELOCITY = 0.05; // px/frame below which the fling stops
/** Pixels per line for `WheelEvent.DOM_DELTA_LINE`, the browsers' usual line scroll step. */
const WHEEL_LINE_HEIGHT = 16;

/**
 * SmoothScrollService — Lenis-inspired smooth scroll for Angular.
 *
 * Desktop: intercepts wheel events → lerp interpolation → synthetic scrollTop.
 * Mobile:  listens to native touch scroll → lerp interpolation → synthetic scrollTop.
 *          Native scroll is prevented during touch to avoid the vibration conflict.
 *
 * The `scrollY` signal is updated on every frame the service scrolls (and on native scrolls), and can be consumed by
 * `MoveScrollDirective` (or any other consumer) to react to smooth scroll position
 * without relying on the native `scroll` event (which is NOT fired during smooth scroll).
 *
 * Usage (in app root or a layout service):
 *
 *   constructor() {
 *     inject(SmoothScrollService).init();
 *   }
 *
 * Experimental API — may change significantly between minor versions.
 *
 * @stability experimental
 * @experimental
 */
@Injectable({ providedIn: 'root' })
export class SmoothScrollService implements OnDestroy {
  readonly #document = inject(DOCUMENT);
  readonly #platformId = inject(PLATFORM_ID);
  readonly #defaults = inject(MOVEMENT_CONFIG);

  /** Lerp factor — lower = smoother/slower, higher = snappier. Range 0–1. */
  #lerp = 0.1;

  #targetY = 0;
  #currentY = 0;
  /** Pending frame, or 0. The loop runs only while there is motion to apply (spec 026). */
  #rafId = 0;
  /** Touch fling velocity in px/frame, decayed by the same loop; 0 when there is none. */
  #momentum = 0;
  #reducedMotionQuery: MediaQueryList | null = null;
  #isRunning = false;
  #scrollElement: HTMLElement | null = null;
  /** The element `init()` left to native scrolling because motion is off; `scrollTo()` jumps it. */
  #nativeElement: HTMLElement | null = null;
  /**
   * Where `scroll` events for `#scrollElement` are dispatched. For the page itself that is the
   * Document, not `documentElement` — a listener on `documentElement` never fires for page scroll,
   * which is how the native-scroll resync below went dead in the default configuration.
   */
  #scrollEventTarget: EventTarget | null = null;

  /**
   * Reactive scroll position (in pixels) updated on every RAF tick.
   * Use this signal instead of listening to `window.scroll` when smooth scroll is active,
   * since native scroll events are NOT fired during lerp-based scrolling.
   */
  readonly scrollY = signal(0);

  // Touch tracking
  #touchStartY = 0;
  #lastTouchY = 0;
  #touchVelocity = 0;
  #isTouching = false;
  #lastTouchTimestamp = 0;

  // ─── Event handlers ────────────────────────────────────────────────────────

  readonly #onWheel = (e: WheelEvent): void => {
    // Left to the browser: pinch-zoom (trackpads report it as ctrl+wheel), horizontal scrolling,
    // a reduced-motion preference turned on after init(), and nested scrollable containers.
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || this.#reducedNow()) return;
    if (this.#isInsideScrollable(e.target as HTMLElement)) return;
    e.preventDefault();
    this.#momentum = 0;
    this.#targetY = this.#clamp(this.#targetY + this.#wheelPixels(e));
    this.#wake();
  };

  readonly #onTouchStart = (e: TouchEvent): void => {
    if (this.#isInsideScrollable(e.target as HTMLElement)) return;
    // A new touch catches the page: the previous fling stops instead of carrying on underneath.
    this.#momentum = 0;
    this.#isTouching = true;
    this.#touchVelocity = 0;
    this.#touchStartY = e.touches[0].clientY;
    this.#lastTouchY = this.#touchStartY;
    this.#lastTouchTimestamp = e.timeStamp;
  };

  readonly #onTouchMove = (e: TouchEvent): void => {
    if (!this.#isTouching) return;
    if (this.#isInsideScrollable(e.target as HTMLElement)) return;
    if (this.#reducedNow()) return;

    // Prevent native scroll on the root element — we handle it ourselves
    e.preventDefault();

    const currentY = e.touches[0].clientY;
    const deltaTime = Math.max(e.timeStamp - this.#lastTouchTimestamp, 1);
    const deltaY = this.#lastTouchY - currentY; // inverted: swipe up → scroll down

    // Track velocity (px/ms) for momentum after lift
    this.#touchVelocity = deltaY / deltaTime;

    this.#targetY = this.#clamp(this.#targetY + deltaY);

    this.#lastTouchY = currentY;
    this.#lastTouchTimestamp = e.timeStamp;
    this.#wake();
  };

  readonly #onTouchEnd = (): void => {
    this.#isTouching = false;
    // Apply momentum: fling the targetY by velocity × decay frames
    this.#applyMomentum();
  };

  /**
   * There is no keyboard listener by design — arrow keys, Page Up/Down, Home/End, and
   * Tab-triggered focus-into-view scrolling are all native browser scroll behavior, never
   * intercepted here. Without this handler, native scroll would still change `scrollTop` (nothing
   * prevents it), but the RAF loop would fight it on the very next frame, snapping back toward the
   * stale `#targetY` — keyboard scrolling would be effectively broken while smooth scroll is
   * active. Detecting a `scrollTop` change this service did not itself write and resyncing to it
   * lets every native/keyboard scroll path just work.
   */
  readonly #onNativeScroll = (): void => {
    if (!this.#scrollElement) return;

    const current = this.#scrollElement.scrollTop;
    if (Math.abs(current - this.#lastAppliedY) < 0.5) return;

    this.#targetY = current;
    this.#currentY = current;
    this.#lastAppliedY = current;
    // A keyboard, focus or programmatic scroll takes over from a fling in progress.
    this.#momentum = 0;
    // #tick no longer writes while idle, so keep the signal in step with native scrolling here.
    this.scrollY.set(current);
  };

  /** The `scrollTop` value `#applyScroll()` last wrote — used to detect a foreign (non-wheel,
   * non-touch, e.g. keyboard or programmatic) scroll in `#onNativeScroll`. */
  #lastAppliedY = 0;

  // ─── Public API ────────────────────────────────────────────────────────────

  /** Whether the service is currently active (i.e. `init()` has been called). */
  get isActive(): boolean {
    return this.#isRunning;
  }

  /** The element the service is currently driving, or `null` when inactive. */
  get activeElement(): HTMLElement | null {
    return this.#scrollElement;
  }

  init(options: { lerp?: number; element?: HTMLElement } = {}): void {
    if (!isPlatformBrowser(this.#platformId)) return;

    if (this.#isRunning) {
      // `SmoothScrollService` is a root singleton: only one element can drive it at a time.
      // Re-initializing the same element (e.g. a re-run `ngOnInit`) is a harmless no-op; a
      // *different* element means two `[moveSmoothScroll]` instances (or a directive plus a
      // manual `init()` call) are competing for the same service.
      if (options.element && options.element !== this.#scrollElement) {
        movementWarn(
          'SmoothScrollService is already driving a different element. It is a root singleton — ' +
            'use [moveSmoothScroll]/init() on only one element at a time, or inject the service ' +
            'directly where you need to coordinate multiple containers.',
        );
      }
      return;
    }

    // Respect user motion preferences: smooth scroll overrides native scroll,
    // which can be disorienting for users who prefer reduced motion. The app's kill switch counts too.
    if (this.#defaults.disabled || prefersReducedMotion(this.#document)) {
      this.#nativeElement = options.element ?? this.#document.documentElement;
      return;
    }
    this.#nativeElement = null;

    this.#lerp = options.lerp ?? 0.1;
    const view = this.#document.defaultView;
    this.#reducedMotionQuery =
      typeof view?.matchMedia === 'function'
        ? view.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.#scrollElement = options.element ?? this.#document.documentElement;
    this.#currentY = this.#scrollElement.scrollTop;
    this.#targetY = this.#currentY;
    this.#lastAppliedY = this.#currentY;

    const el = this.#scrollElement;

    el.addEventListener('wheel', this.#onWheel, { passive: false });

    // Touch events must also be non-passive to call preventDefault()
    el.addEventListener('touchstart', this.#onTouchStart, { passive: true });
    el.addEventListener('touchmove', this.#onTouchMove, { passive: false });
    el.addEventListener('touchend', this.#onTouchEnd, { passive: true });

    // Setting `scrollTop` (this service's own writes, in #applyScroll) also fires this event, so
    // #onNativeScroll compares against #lastAppliedY to tell those apart from a foreign
    // (keyboard/programmatic) scroll it needs to resync to.
    this.#scrollEventTarget = this.#isPageScroller(el) ? this.#document : el;
    this.#scrollEventTarget.addEventListener('scroll', this.#onNativeScroll, { passive: true });

    this.#isRunning = true;
    this.#wake();
  }

  destroy(): void {
    if (!isPlatformBrowser(this.#platformId)) return;
    this.#isRunning = false;
    this.#nativeElement = null;
    cancelAnimationFrame(this.#rafId);
    this.#rafId = 0;
    this.#momentum = 0;
    this.#isTouching = false;
    this.#reducedMotionQuery = null;

    const el = this.#scrollElement;
    if (el) {
      el.removeEventListener('wheel', this.#onWheel);
      el.removeEventListener('touchstart', this.#onTouchStart);
      el.removeEventListener('touchmove', this.#onTouchMove);
      el.removeEventListener('touchend', this.#onTouchEnd);
    }
    this.#scrollEventTarget?.removeEventListener('scroll', this.#onNativeScroll);

    this.#scrollElement = null;
    this.#scrollEventTarget = null;
  }

  /** Scrolls to a Y position; jumps there when `instant` or when motion is off. */
  scrollTo(y: number, instant = false): void {
    if (this.#nativeElement) {
      this.#nativeElement.scrollTop = y;
      return;
    }
    this.#targetY = this.#clamp(y);
    this.#momentum = 0;
    if (instant || this.#reducedNow()) {
      this.#currentY = this.#targetY;
      this.#applyScroll(this.#currentY);
      return;
    }
    this.#wake();
  }

  ngOnDestroy(): void {
    this.destroy();
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  /** Schedules the loop if it is not already pending. */
  #wake(): void {
    if (!this.#isRunning || this.#rafId !== 0 || typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.#rafId = requestAnimationFrame(() => this.#tick());
  }

  #tick(): void {
    this.#rafId = 0;
    if (!this.#isRunning) return;

    // Lenis-style momentum after a finger lift: the fling decays by a fixed friction per frame.
    if (this.#momentum !== 0) {
      this.#momentum *= MOMENTUM_FRICTION;
      if (Math.abs(this.#momentum) < MOMENTUM_MIN_VELOCITY) this.#momentum = 0;
      else this.#targetY = this.#clamp(this.#targetY + this.#momentum);
    }

    // Only write while this service's own lerp is moving. Writing `scrollTop` while idle — even
    // the same value — cancels a native smooth scroll in progress (WebKit animates keyboard
    // scrolling), and the stale write could land before the `scroll` event that would resync it.
    if (this.#currentY !== this.#targetY) {
      this.#currentY += (this.#targetY - this.#currentY) * this.#lerp;

      if (Math.abs(this.#targetY - this.#currentY) < 0.1) {
        this.#currentY = this.#targetY;
      }

      this.#applyScroll(this.#currentY);
    }

    // At rest nothing is scheduled; wheel, touch and scrollTo() wake the loop again.
    if (this.#currentY !== this.#targetY || this.#momentum !== 0) this.#wake();
  }

  /** Starts the fling recorded by the last touchmove (px/ms → px per ~16 ms frame). */
  #applyMomentum(): void {
    this.#momentum = this.#touchVelocity * 16;
    if (Math.abs(this.#momentum) < MOMENTUM_MIN_VELOCITY) this.#momentum = 0;
    this.#wake();
  }

  /** `deltaY` in pixels; Firefox reports mouse wheels in lines (deltaMode 1). */
  #wheelPixels(e: WheelEvent): number {
    if (e.deltaMode === 1) return e.deltaY * WHEEL_LINE_HEIGHT;
    if (e.deltaMode === 2) return e.deltaY * (this.#scrollElement?.clientHeight ?? 0);
    return e.deltaY;
  }

  #reducedNow(): boolean {
    return this.#reducedMotionQuery?.matches === true;
  }

  #applyScroll(y: number): void {
    if (!this.#scrollElement) return;
    this.#scrollElement.scrollTop = y;
    this.#lastAppliedY = this.#scrollElement.scrollTop;
    // Update the reactive signal so consumers (e.g. MoveScrollDirective) can react
    // without relying on native scroll events which don't fire during lerp-based scroll.
    this.scrollY.set(y);
  }

  /** True when `el` scrolls the page itself, whose `scroll` events fire on the Document. */
  #isPageScroller(el: HTMLElement): boolean {
    return el === this.#document.documentElement || el === this.#document.scrollingElement;
  }

  #getMaxScroll(): number {
    if (!this.#scrollElement) return 0;
    return this.#scrollElement.scrollHeight - this.#scrollElement.clientHeight;
  }

  #clamp(y: number): number {
    return Math.max(0, Math.min(y, this.#getMaxScroll()));
  }

  /**
   * Checks if the element is inside a scrollable container OTHER than the root scroll element.
   * Used to let native scroll handle inner overflow-y:auto containers (like Lenis does).
   */
  #isInsideScrollable(el: HTMLElement): boolean {
    let current: HTMLElement | null = el.parentElement;
    while (current && current !== this.#scrollElement) {
      const { overflowY } = getComputedStyle(current);
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        current.scrollHeight > current.clientHeight
      ) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }
}
