import { AnimationControls } from './animation-controls';

/**
 * Internal — not barrel-exported. Reads the marker the library's own players carry; a foreign
 * `AnimationControls` implementation has none and reads as completed.
 */
export function wasCancelled(controls: AnimationControls): boolean {
  return (controls as { cancelled?: boolean }).cancelled === true;
}
