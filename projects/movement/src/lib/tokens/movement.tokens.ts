import { InjectionToken } from '@angular/core';

/**
 * The resolved, library-wide animation defaults — what `MOVEMENT_CONFIG` injects. Every timing
 * value here is already normalized to milliseconds; `provideMovement()` is where `"320ms"` /
 * `"0.32s"` are accepted.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export interface MovementConfig {
  /** Default duration, in milliseconds. */
  duration: number;
  /** Default CSS easing. */
  easing: string;
  /** Default delay, in milliseconds. */
  delay: number;
  /**
   * Application-level kill switch: `true` turns every animation into an instant jump to its end
   * state. **Not** the reduced-motion mechanism — the library already honours the user's
   * `prefers-reduced-motion: reduce` preference automatically, whatever this is set to. Use it
   * for app-owned reasons: a user-facing "disable animations" setting, visual regression tests.
   *
   * Precedence: OS reduced-motion preference (always wins) → this flag → per-element
   * `moveDisabled`.
   */
  disabled: boolean;
  iterations?: number;
  /**
   * What happens under the OS reduced-motion preference. `'instant'` (default) jumps to the end
   * state. `'fade'` turns entrance and exit animations (`move`, `moveEnter`, `moveLeave`,
   * `[moveAnimation]`, presence and `MoveAnimator`) into a 150 ms opacity change, with movement
   * applied instantly. Gestures, scroll, loops and text stay instant, and so does `disabled`.
   */
  reducedMotion?: 'instant' | 'fade';
  /**
   * What entrances do on elements that came in the server's HTML, which the visitor already sees when
   * hydration starts. `'play'` (default) hides them and plays the entrance. `'skip'` goes straight to
   * its end state for `moveEnter`, `[move]` and `[moveAnimation]`, and for the `moveInView` and
   * `moveText` that are on screen; the ones further down still enter when they are reached. Elements
   * the client creates later, state changes and exits always animate.
   */
  hydratedEntrances?: 'play' | 'skip';
}

/**
 * The built-in timing defaults (duration, easing, delay) used when nothing is configured.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export const MOVEMENT_DEFAULTS: MovementConfig = {
  duration: 300,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  delay: 0,
  disabled: false,
  iterations: 1,
};

/**
 * Injection token for the resolved library-wide defaults; override them with
 * `provideMovement(config)`.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
export const MOVEMENT_CONFIG = new InjectionToken<MovementConfig>('MOVEMENT_CONFIG', {
  factory: () => ({ ...MOVEMENT_DEFAULTS }),
});
