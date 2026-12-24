import { InjectionToken } from '@angular/core';

export interface MoveStaggerProvider {
  register(el: HTMLElement): void;
  unregister(el: HTMLElement): void;
  getDelay(el: HTMLElement): number;
  /**
   * Plays elements that become visible in the same frame as one group: `play` runs on the next frame
   * with the element's delay inside that group. Returns a function that withdraws the element.
   */
  enter(el: HTMLElement, play: (delay: number) => void): () => void;
}

export const MOVE_STAGGER_PARENT = new InjectionToken<MoveStaggerProvider>('MOVE_STAGGER_PARENT');
