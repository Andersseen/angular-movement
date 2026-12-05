import { AnimationControls } from './animation-controls';

/**
 * Shared foundation for WAAPI-backed animation players.
 * Handles promise resolution, play/pause/cancel, currentTime, and the finish
 * listener pattern (commitStyles + cancel + resolve + onDone).
 *
 * `finished` always resolves and never rejects — on natural finish, on `cancel()`, and on an
 * external cancellation of the underlying animation. This is the public `AnimationControls`
 * contract.
 */
export abstract class BaseAnimationPlayer implements AnimationControls {
  #animation: Animation | null = null;
  #settled = false;
  #cancelled = false;
  #resolveFinished!: () => void;
  readonly finished = new Promise<void>((resolve) => {
    this.#resolveFinished = resolve;
  });

  constructor(onDone?: () => void) {
    if (onDone) {
      this.finished.then(onDone).catch(() => {
        /* ignore */
      });
    }
  }

  /**
   * @param commit `false` for targets that have no inline style to commit to (pseudo-elements):
   *   the animation is left to end on its own instead of being committed and cancelled.
   */
  protected attachAnimation(animation: Animation | null, onDone?: () => void, commit = true): void {
    this.#animation = animation;

    if (!animation) {
      this.#settle(false);
      onDone?.();
      return;
    }

    animation.addEventListener(
      'finish',
      () => {
        // `finished` resolves and `onDone` runs whatever happens while committing: an exception
        // here would otherwise skip both and leave every awaiting caller hanging.
        // Settled before committing: the `cancel()` below must not read as an interruption.
        this.#settled = true;
        try {
          if (commit) {
            commitFinalState(animation);
            animation.cancel();
          }
        } finally {
          this.#settle(false);
          onDone?.();
        }
      },
      { once: true },
    );

    // Something other than this player cancelled the animation — a skipped View Transition
    // tearing down its pseudo-elements, `el.getAnimations().forEach((a) => a.cancel())`. Without
    // this, `finished` would never settle and an awaiting caller would hang. Same outcome as
    // `cancel()`: resolved, `onDone` not called.
    animation.addEventListener('cancel', () => this.#settle(true), { once: true });
  }

  play(): void {
    this.#animation?.play();
  }

  pause(): void {
    this.#animation?.pause();
  }

  cancel(): void {
    // Marked first: cancelling the animation may notify listeners synchronously.
    this.#settle(true);
    if (this.#animation?.playState !== 'idle') {
      this.#animation?.cancel();
    }
  }

  /**
   * Internal, not part of `AnimationControls`: whether this player ended by being cancelled rather
   * than by finishing. `finished` resolves in both cases; scoped orchestration needs the difference.
   */
  get cancelled(): boolean {
    return this.#cancelled;
  }

  #settle(cancelled: boolean): void {
    // The first outcome wins: cancelling a finished player is not an interruption.
    if (!this.#settled) this.#cancelled = cancelled;
    this.#settled = true;
    this.#resolveFinished();
  }

  protected resolveAndCleanup(onDone?: () => void): void {
    this.#settle(false);
    onDone?.();
  }

  get currentTime(): number {
    return (this.#animation?.currentTime as number) ?? 0;
  }

  set currentTime(time: number) {
    if (this.#animation) {
      this.#animation.currentTime = time;
    }
  }
}

/** Timing members of a keyframe that are not CSS properties. */
const NON_STYLE_KEYS = new Set(['offset', 'computedOffset', 'easing', 'composite']);

/**
 * Writes the animation's end state into the target's inline style so it survives `cancel()`.
 *
 * `commitStyles()` throws `InvalidStateError` when the target is not rendered — `display: none` on
 * it or an ancestor (a column hidden by a media query, a closed `<details>`). Nothing is painted
 * then, but the element still needs its final state for when it is shown, so the end keyframe is
 * written inline instead. A failure here is swallowed: the caller must still cancel and resolve.
 */
function commitFinalState(animation: Animation): void {
  try {
    animation.commitStyles?.();
    if (committedTheStartFrame(animation)) applyEndKeyframe(animation);
    return;
  } catch {
    // Not rendered — fall through to the keyframe fallback.
  }

  try {
    applyEndKeyframe(animation);
  } catch {
    // Nothing more can be done; the animation still ends cleanly.
  }
}

interface CommitTarget {
  element: Element;
  style: CSSStyleDeclaration;
  /** The keyframe playback stops on, and the one at the other end of the timeline. */
  end: ComputedKeyframe;
  start: ComputedKeyframe;
}

function commitTarget(animation: Animation): CommitTarget | null {
  const effect = animation.effect as KeyframeEffect | null;
  if (!effect || typeof effect.getKeyframes !== 'function' || effect.pseudoElement) return null;

  const element = effect.target as (Element & Partial<ElementCSSInlineStyle>) | null;
  if (!element?.style) return null;

  const frames = effect.getKeyframes();
  if (!frames.length) return null;

  const first = frames[0];
  const last = frames[frames.length - 1];
  const reversed = endsOnFirstFrame(effect.getTiming());
  return {
    element,
    style: element.style,
    end: reversed ? first : last,
    start: reversed ? last : first,
  };
}

/**
 * WebKit's `commitStyles()` can write the *first* keyframe of a delayed `translate` animation that
 * finishes after its siblings (spec 025; reproduced in Playwright WebKit with plain WAAPI). A
 * finished animation can never legitimately commit the value it started from when its end value
 * differs, so that result is detected and replaced. A no-op in engines that commit correctly.
 */
function committedTheStartFrame(animation: Animation): boolean {
  const target = commitTarget(animation);
  if (!target) return false;

  // Normalizes a keyframe value the way the browser serializes inline style.
  const probe = target.element.ownerDocument.createElement('div').style as unknown as Record<
    string,
    string
  >;
  const normalize = (property: string, value: unknown): string => {
    probe[property] = String(value);
    return probe[property];
  };

  const committed = target.style as unknown as Record<string, string>;
  return Object.entries(target.start).some(([property, value]) => {
    const end = target.end[property];
    if (NON_STYLE_KEYS.has(property) || property.startsWith('--')) return false;
    if (value === null || value === undefined || end === null || end === undefined) return false;
    const from = normalize(property, value);
    return from !== '' && committed[property] === from && normalize(property, end) !== from;
  });
}

function applyEndKeyframe(animation: Animation): void {
  const target = commitTarget(animation);
  if (!target) return;

  const { style, end } = target;
  for (const [property, value] of Object.entries(end)) {
    if (NON_STYLE_KEYS.has(property) || value === null || value === undefined) continue;
    if (property.startsWith('--')) {
      style.setProperty(property, String(value));
    } else {
      // Keyframe keys are camelCase CSSOM names (`backgroundColor`, `cssFloat`).
      (style as unknown as Record<string, string>)[property] = String(value);
    }
  }
}

/** Whether playback stops on the first keyframe rather than the last. */
function endsOnFirstFrame(timing: EffectTiming): boolean {
  const iterations = Math.max(1, Math.ceil(Number(timing.iterations ?? 1)) || 1);
  switch (timing.direction) {
    case 'reverse':
      return true;
    case 'alternate':
      return iterations % 2 === 0;
    case 'alternate-reverse':
      return iterations % 2 === 1;
    default:
      return false;
  }
}
