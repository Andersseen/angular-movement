import { AnimationControls } from './animation-controls';
import { AnimationEngine } from './animation-engine.service';
import { MoveKeyframes, MoveValuePair } from '../presets/presets.types';
import { MovementConfig } from '../tokens/movement.tokens';
import { motionOff, prefersReducedMotion } from '../directives/move-animation.utils';

/** Internal: the `reducedMotion: 'fade'` path shared by entrance and exit animations. */
const FADE_DURATION = 150;

export type FadePhase = 'enter' | 'leave' | 'other';

/** True when this animation should become a fade. The app's own kill switch stays instant. */
export function usesReducedFade(
  defaults: MovementConfig,
  documentRef: Document,
  disabledOverride: boolean | undefined,
): boolean {
  return (
    defaults.reducedMotion === 'fade' &&
    !motionOff(defaults, disabledOverride) &&
    prefersReducedMotion(documentRef)
  );
}

/** Movement jumps to its end; only opacity travels. */
function fadeFrames(host: Element, frames: MoveKeyframes, phase: FadePhase): MoveKeyframes {
  const result: MoveKeyframes = {};
  for (const key in frames) {
    const values = frames[key];
    if (!values?.length) continue;
    const last = values[values.length - 1];
    result[key] = (key === 'opacity' ? [values[0], last] : [last, last]) as MoveValuePair;
  }

  if (!result['opacity'] && phase !== 'other' && Object.keys(result).length > 0) {
    const computed = host.ownerDocument.defaultView?.getComputedStyle(host).opacity;
    const current = computed ? Number(computed) : 1;
    result['opacity'] = phase === 'enter' ? [0, current || 1] : [current, 0];
  }

  return result;
}

export function playReducedFade(
  engine: AnimationEngine,
  host: Element,
  frames: MoveKeyframes,
  phase: FadePhase,
  delay: number,
  onDone?: () => void,
): AnimationControls | null {
  return engine.play(host, fadeFrames(host, frames, phase), {
    config: { duration: FADE_DURATION, easing: 'linear', delay, disabled: false, iterations: 1 },
    delay,
    onDone,
  });
}
