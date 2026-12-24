import { MoveKeyframes } from '../presets/presets.types';
import { AnimationControls } from './animation-controls';

/**
 * Internal bookkeeping only — never exported from the public barrel.
 *
 * Tracks, per host element, the most recent `AnimationControls` handed out by
 * `AnimationEngine.play()`. This exists for exactly one purpose: letting `MoveDragDirective`
 * unconditionally preempt an in-flight engine-driven animation (hover/tap/focus/variants/layout/
 * animate/loop) the instant a drag gesture starts on the same element, instead of racing it — see
 * "Transform ownership and composition" in `docs/ai/ARCHITECTURE.md`.
 *
 * Deliberately not used the other way around (a new engine-driven animation does not cancel a
 * previous one on the same element): two WAAPI animations composing concurrently on different
 * properties is normal, desired layering, not a conflict to resolve.
 */
const activePlayers = new WeakMap<Element, AnimationControls>();

/**
 * Scoped orchestration (`injectMotionScope`) owns writes per element *and written property*, so
 * opacity and transform steps coexist while a second writer of the same property takes over. Only
 * scoped steps are tracked here: directive and `MoveAnimator` animations keep native layering.
 */
const scopedClaims = new WeakMap<Element, Map<string, AnimationControls>>();

/**
 * Gives `controls` ownership of `channels` on `host`. Call `claimScopedChannels()` *before* playing
 * to cancel the previous owners, then this to record the new one.
 */
export function registerScopedClaim(
  host: Element,
  channels: readonly string[],
  controls: AnimationControls,
): void {
  const claims = scopedClaims.get(host) ?? new Map<string, AnimationControls>();
  for (const channel of channels) claims.set(channel, controls);
  scopedClaims.set(host, claims);

  void controls.finished.then(() => {
    for (const channel of channels) {
      if (claims.get(channel) === controls) claims.delete(channel);
    }
  });
}

/** Cancels the scoped owners of any of `channels` on `host`; other channels keep running. */
export function releaseScopedChannels(host: Element, channels: readonly string[]): void {
  const claims = scopedClaims.get(host);
  if (!claims) return;

  for (const channel of channels) {
    const owner = claims.get(channel);
    if (!owner) continue;
    claims.delete(channel);
    owner.cancel();
  }
}

/** What each unfinished player is animating, so whatever interrupts it can carry on from there. */
const playing = new WeakMap<AnimationControls, MoveKeyframes>();

export function runningFrames(
  controls: AnimationControls | null | undefined,
): MoveKeyframes | undefined {
  return controls ? playing.get(controls) : undefined;
}

/** `moveEnter`'s player per host: `moveLeave`, a different directive, has to take over from it. */
const entrances = new WeakMap<Element, AnimationControls>();

export function registerEntrance(host: Element, controls: AnimationControls | null): void {
  if (controls) entrances.set(host, controls);
}

export function entranceOf(host: Element): AnimationControls | undefined {
  return entrances.get(host);
}

/**
 * Registers `controls` as the host's current engine-driven player, replacing whatever was
 * registered before. Self-clears once the player settles, so a stale reference is never handed
 * back to a later caller.
 */
export function registerActivePlayer(
  host: Element,
  controls: AnimationControls | null,
  frames?: MoveKeyframes,
): void {
  if (!controls) {
    activePlayers.delete(host);
    return;
  }

  activePlayers.set(host, controls);
  if (frames) playing.set(controls, frames);
  void controls.finished.then(() => {
    playing.delete(controls);
    if (activePlayers.get(host) === controls) {
      activePlayers.delete(host);
    }
  });
}

/**
 * Cancels the host's currently-registered engine-driven player, if any. Safe to call
 * unconditionally — a no-op when nothing is registered or the player already settled.
 */
export function cancelActivePlayer(host: Element): void {
  // Whoever takes the element over (drag, `set()`, `clear()`) takes every scoped channel on it, not
  // only the latest player. Pseudo-element claims are a different render target and are left alone.
  const claims = scopedClaims.get(host);
  if (claims) {
    releaseScopedChannels(
      host,
      [...claims.keys()].filter((channel) => !channel.startsWith('::')),
    );
  }

  const controls = activePlayers.get(host);
  if (!controls) return;

  activePlayers.delete(host);
  controls.cancel();
}

/** Whether an engine-driven player currently owns the host. */
export function hasActivePlayer(host: Element): boolean {
  return activePlayers.has(host);
}

/** A player that can report how fast a channel is moving (springs and drag releases). */
export interface VelocitySource {
  channelVelocity(key: string): number;
}

export function channelVelocity(host: Element, key: string): number | undefined {
  const player = activePlayers.get(host) as Partial<VelocitySource> | undefined;
  return player?.channelVelocity?.(key);
}
