import { InjectionToken } from '@angular/core';

export interface MoveStaggerProvider {
  register(el: HTMLElement): void;
  unregister(el: HTMLElement): void;
  /** The delay of an element among every registered one, however long ago each arrived. */
  getDelay(el: HTMLElement): number;
  /** The delay of an element among those registered in the same change-detection pass. */
  getEnterDelay(el: HTMLElement): number;
  /**
   * Adds an element to the group that leaves in this change-detection pass. Read the delay it returns
   * a microtask later, when the group is complete.
   */
  leave(el: HTMLElement): () => number;
  /**
   * Plays elements that become visible in the same frame as one group: `play` runs on the next frame
   * with the element's delay inside that group. Returns a function that withdraws the element.
   */
  enter(el: HTMLElement, play: (delay: number) => void): () => void;
}

export const MOVE_STAGGER_PARENT = new InjectionToken<MoveStaggerProvider>('MOVE_STAGGER_PARENT');
