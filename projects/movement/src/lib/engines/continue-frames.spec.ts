import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MoveKeyframes } from '../presets/presets.types';
import { registerActivePlayer } from './active-player-registry';
import { AnimationControls } from './animation-controls';
import { continueFrames, like } from './continue-frames';

/** What a real browser shows is covered by `e2e-library/interruption*.spec.ts`. */
describe('continueFrames', () => {
  let host: HTMLElement;

  /** A running animation that shows `shown` until it is cancelled. */
  function running(frames: MoveKeyframes, shown: Record<string, string>): AnimationControls {
    Object.assign(host.style, shown);
    const controls = {
      cancel: vi.fn(() => Object.keys(shown).forEach((key) => host.style.removeProperty(key))),
      finished: new Promise<void>(() => undefined),
    } as unknown as AnimationControls;
    registerActivePlayer(host, controls, frames);
    return controls;
  }

  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    vi.stubGlobal(
      'DOMMatrix',
      class {
        is2D = true;
        m11 = 1;
        m12 = 0;
        m13 = 0;
        m21 = 0;
        m22 = 1;
        m23 = 0;
        m41 = 0;
        m42 = 0;
      },
    );
  });

  afterEach(() => {
    host.remove();
    vi.unstubAllGlobals();
  });

  it('starts from the visible value and cancels the interrupted player', () => {
    const player = running({ opacity: [1, 0] }, { opacity: '0.4' });
    expect(continueFrames(host, player, { opacity: [0, 0.2, 1] })).toEqual({
      opacity: [0.4, 0.2, 1],
    });
    expect(player.cancel).toHaveBeenCalledOnce();
  });

  it('goes straight to the last value on the way to rest', () => {
    const player = running({ opacity: [1, 0] }, { opacity: '0.4' });
    expect(continueFrames(host, player, { opacity: [0, 0.2, 1] }, true)).toEqual({
      opacity: [0.4, 1],
    });
  });

  it('lets a channel the new frames do not name finish its way', () => {
    const player = running({ opacity: [1, 0], width: ['0px', '90px'] }, { width: '30px' });
    expect(continueFrames(host, player, { opacity: [0, 1] })['width']).toEqual(['30px', '90px']);
  });

  it('leaves the frames alone when nothing is running', () => {
    const frames = { opacity: [0, 1] };
    expect(continueFrames(host, null, frames)).toBe(frames);
  });

  it('cancels and starts over where the browser cannot tell what is visible', () => {
    vi.stubGlobal('DOMMatrix', undefined);
    const player = running({ opacity: [1, 0] }, { opacity: '0.4' });
    const frames = { opacity: [0, 1] };
    expect(continueFrames(host, player, frames)).toBe(frames);
    expect(player.cancel).toHaveBeenCalledOnce();
  });

  it('keeps a number a number, so springs can interpolate it', () => {
    expect(like('30px', 90)).toBe(30);
    expect(like('30px', '90px')).toBe('30px');
    expect(like('red', 1)).toBe('red');
  });
});
