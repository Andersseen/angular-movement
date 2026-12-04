import { movementWarn } from '../dev-warn';

/**
 * Splits text into user-perceived characters (extended grapheme clusters), so joined emoji, skin
 * tones, flags and combining accents stay whole.
 *
 * Returns `null` where `Intl.Segmenter` does not exist. The caller then animates whole words:
 * code-point splitting would corrupt the text, which is worse than a coarser animation.
 */
export function splitGraphemes(text: string): string[] | null {
  const Segmenter = typeof Intl === 'undefined' ? undefined : Intl.Segmenter;
  if (typeof Segmenter !== 'function') {
    movementWarn(
      '[moveText] Intl.Segmenter is not available; animating words instead of characters.',
    );
    return null;
  }
  return Array.from(
    new Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
    (part) => part.segment,
  );
}
