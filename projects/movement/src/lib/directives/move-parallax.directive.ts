import {
  Directive,
  ElementRef,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';
import { SmoothScrollService } from '../scroll/smooth-scroll.service';
import { MoveKeyframes } from '../presets/presets.types';
import { numberAttribute } from './move-animation.utils';
import { MotionPreference } from '../engines/motion-preference';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';

/**
 * Moves the element at a different speed from the scroll, deriving the travel from its size and
 * the viewport.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveParallax]',
  exportAs: 'moveParallax',
})
export class MoveParallaxDirective implements OnInit, OnDestroy {
  readonly moveParallax = input<number, unknown>(0.2, { transform: numberAttribute });
  readonly moveParallaxAxis = input<'x' | 'y'>('y');
  /** Optional CSS selector for a custom scrollable container. Defaults to window scroll. */
  readonly moveParallaxContainer = input<string | null>(null);
  readonly progress = signal(0);

  readonly #documentRef = inject(DOCUMENT);
  readonly #platformId = inject(PLATFORM_ID);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #engine = inject(AnimationEngine);
  readonly #smoothScroll = inject(SmoothScrollService, { optional: true });
  readonly #motion = inject(MotionPreference);
  readonly #defaults = inject(MOVEMENT_CONFIG);

  #player: AnimationControls | null = null;
  #observer: IntersectionObserver | null = null;
  #isVisible = false;
  #scrollListener = () => this.#updateProgress();
  #resizeListener = () => this.#initAnimation();
  #scrollTarget: EventTarget | null = null;
  /** The speed and axis the current player was built for. */
  #animatedFor = '';
  #containerEl: HTMLElement | null = null;

  #elHeight = 0;
  #windowHeight = 0;
  #totalDistance = 0;
  #initialAbsoluteTop = 0;

  constructor() {
    // The first run lands right after `ngOnInit` with nothing changed; later ones follow the inputs
    // and the reduced-motion preference.
    effect(() => {
      const key = `${this.moveParallax()}|${this.moveParallaxAxis()}`;
      const off = this.#motionOff();
      untracked(() => {
        if (off) {
          this.#stopTracking();
        } else if (!this.#observer) {
          this.#startTracking();
        } else if (key !== this.#animatedFor) {
          this.#initAnimation();
          this.#updateProgress();
        }
      });
    });

    effect(() => {
      this.#smoothScroll?.scrollY();
      if (this.#smoothScroll?.isActive && this.#isVisible && !this.#containerEl) {
        this.#updateProgress();
      }
    });
  }

  ngOnInit() {
    if (!this.#motionOff()) this.#startTracking();
  }

  /**
   * Scroll-linked parallax is exactly the motion `prefers-reduced-motion` exists to suppress
   * (WCAG 2.3.3). It stops entirely rather than applying a final state: no transform is the correct
   * resting appearance for a parallax layer. The app's kill switch does the same.
   */
  #motionOff(): boolean {
    return this.#motion.reduced() || this.#defaults.disabled;
  }

  #stopTracking(): void {
    this.#isVisible = false;
    this.#player?.cancel();
    this.#player = null;
    this.#scrollTarget?.removeEventListener('scroll', this.#scrollListener);
    this.#documentRef.defaultView?.removeEventListener('resize', this.#resizeListener);
    this.#observer?.disconnect();
    this.#observer = null;
  }

  #startTracking(): void {
    if (this.#observer || !isPlatformBrowser(this.#platformId)) return;

    const view = this.#documentRef.defaultView;
    if (!view) return;

    const containerSelector = this.moveParallaxContainer();
    this.#containerEl = containerSelector
      ? (this.#documentRef.querySelector(containerSelector) as HTMLElement | null)
      : null;
    this.#scrollTarget = this.#containerEl ?? view;

    this.#initAnimation();

    this.#observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        this.#isVisible = entry.isIntersecting;

        if (entry.isIntersecting) {
          // Defer to the smooth-scroll service only when it is actually the scroll source, i.e.
          // when this directive tracks the page. A custom container scrolls natively either way.
          if (!this.#smoothScroll?.isActive || this.#containerEl) {
            this.#scrollTarget!.addEventListener('scroll', this.#scrollListener, { passive: true });
          }
          this.#updateProgress();
        } else {
          this.#scrollTarget?.removeEventListener('scroll', this.#scrollListener);
        }
      },
      { root: this.#containerEl ?? null },
    );

    this.#observer.observe(this.#host.nativeElement);

    // Re-initialize animation on window resize to update dimensions
    view.addEventListener('resize', this.#resizeListener, { passive: true });
  }

  #initAnimation() {
    const view = this.#documentRef.defaultView;
    if (!view) return;

    this.#windowHeight = this.#containerEl ? this.#containerEl.clientHeight : view.innerHeight;
    this.#elHeight = this.#host.nativeElement.offsetHeight;
    this.#totalDistance = this.#windowHeight + this.#elHeight;

    const initialScrollY = this.#containerEl
      ? this.#containerEl.scrollTop
      : this.#smoothScroll?.isActive
        ? this.#smoothScroll.scrollY()
        : view.scrollY || view.pageYOffset || 0;

    let elTop: number;
    if (this.#containerEl) {
      const containerRect = this.#containerEl.getBoundingClientRect();
      const elRect = this.#host.nativeElement.getBoundingClientRect();
      elTop = elRect.top - containerRect.top + this.#containerEl.scrollTop;
    } else {
      const rect = this.#host.nativeElement.getBoundingClientRect();
      elTop = initialScrollY + rect.top;
    }
    this.#initialAbsoluteTop = elTop;

    const speed = this.moveParallax();
    const axis = this.moveParallaxAxis();
    this.#animatedFor = `${speed}|${axis}`;

    // Total translation distance across the entire scroll intersection
    const translateDist = this.#totalDistance * speed;

    const frames: MoveKeyframes = {};
    if (axis === 'x') {
      frames.x = [translateDist / 2, -translateDist / 2];
    } else {
      frames.y = [translateDist / 2, -translateDist / 2];
    }

    this.#player?.cancel();

    this.#player = this.#engine.play(this.#host.nativeElement, frames, {
      config: { duration: 1000, delay: 0, easing: 'linear', disabled: false, iterations: 1 },
    });
    this.#player?.pause();

    if (this.#player) {
      this.#player.currentTime = 0;
    }
  }

  #updateProgress() {
    const view = this.#documentRef.defaultView;
    if (!view || this.#totalDistance === 0) return;

    // A custom container's own scrollTop always wins: SmoothScrollService reports the page offset,
    // which is meaningless in a container-relative calculation.
    const scrollY = this.#containerEl
      ? this.#containerEl.scrollTop
      : this.#smoothScroll?.isActive
        ? this.#smoothScroll.scrollY()
        : view.scrollY || view.pageYOffset || 0;

    // Efficiently calculate the current visual top without triggering layout thrashing
    // or feedback loops caused by the active CSS transform translating the element.
    const currentVirtualTop = this.#initialAbsoluteTop - scrollY;

    // progress is 0 when element top hits viewport/container bottom (currentVirtualTop === windowHeight)
    // progress is 1 when element bottom hits viewport/container top (currentVirtualTop === -elHeight)
    let p = (this.#windowHeight - currentVirtualTop) / this.#totalDistance;
    p = Math.max(0, Math.min(1, p));

    this.progress.set(p);

    if (this.#player) {
      this.#player.currentTime = p * 1000;
    }
  }

  ngOnDestroy() {
    this.#stopTracking();
  }
}
