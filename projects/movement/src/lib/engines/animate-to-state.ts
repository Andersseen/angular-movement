import { AnimationControls } from './animation-controls';
import { AnimationEngine } from './animation-engine.service';
import { MoveKeyframes, MoveKeyframeState, MoveValuePair } from '../presets/presets.types';
import { MovementConfig } from '../tokens/movement.tokens';
import { prefersReducedMotion, resolveMovementConfig } from '../directives/move-animation.utils';
import { normalizeTime } from '../move-time';
import { cancelActivePlayer, channelVelocity, VelocitySource } from './active-player-registry';
import { formatTransform, readRenderedTransform, readTransformState } from './transform-state';
import { externallyPositioned } from './externally-positioned';
import { finiteOr, resolveSpringParams, SpringParams, stepSpring } from './spring-step';
import { playReducedFade, usesReducedFade } from './reduced-fade';
import { SIMULATION_MAX_ITERATIONS, SIMULATION_TICK_RATE } from '../constants';
import type { MoveAnimateOptions } from './move-animator.service';

/** Internal — the target-only form of `MoveAnimator.animate()`. */

const KEYFRAME_SPRING_DEFAULTS: SpringParams = { stiffness: 100, damping: 10, mass: 1 };
const TRANSFORM_KEYS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate', 'rotateX', 'rotateY'];

interface Channel {
  key: string;
  from: number | string;
  to: number | string;
  /** Appended to every sampled number (`'px'` for a CSS length). */
  unit: string;
}

export function animateToState(
  engine: AnimationEngine,
  documentRef: Document,
  defaults: MovementConfig,
  host: Element,
  state: MoveKeyframeState,
  options: MoveAnimateOptions,
): AnimationControls | null {
  const config = resolveMovementConfig(
    defaults,
    {
      duration: normalizeTime('duration', options.duration),
      easing: options.easing,
      delay: normalizeTime('delay', options.delay),
      disabled: options.disabled,
      iterations: options.iterations,
    },
    prefersReducedMotion(documentRef),
  );

  const keys = Object.keys(state).filter((key) => state[key] !== undefined);
  const view = documentRef.defaultView;

  if (!view || typeof (host as HTMLElement).animate !== 'function' || options.pseudoElement) {
    // Nothing can be sampled (server, pseudo-element): commit the target.
    const frames: MoveKeyframes = {};
    for (const key of keys) frames[key] = [state[key]!];
    return engine.play(host, frames, { disabled: true, onDone: options.onDone });
  }

  // Sample everything before cancelling: a cancelled animation snaps back to its inline style.
  const channels = readChannels(host as HTMLElement, view, state, keys);
  const velocities = new Map(keys.map((key) => [key, channelVelocity(host, key)]));
  const place = keys.some((key) => TRANSFORM_KEYS.includes(key))
    ? placement(host as HTMLElement, keys)
    : null;

  cancelActivePlayer(host);
  place?.();

  const frames: MoveKeyframes = {};
  for (const { key, from, to, unit } of channels) {
    frames[key] = (unit ? [`${from}${unit}`, `${to}${unit}`] : [from, to]) as MoveValuePair;
  }

  if (config.disabled) {
    if (usesReducedFade(defaults, documentRef, options.disabled) && frames['opacity']) {
      return playReducedFade(engine, host, frames, 'other', config.delay, options.onDone);
    }
    return engine.play(host, frames, { disabled: true, onDone: options.onDone });
  }

  if (!options.spring && config.easing !== 'spring') {
    return engine.play(host, frames, {
      config,
      delay: config.delay,
      iterations: config.iterations,
      transition: options.transition,
      onDone: options.onDone,
    });
  }

  const spring = options.spring ?? {};
  const params = resolveSpringParams(spring, KEYFRAME_SPRING_DEFAULTS, 'moveSpring');
  const series = channels.map((channel) =>
    simulate(
      channel,
      velocities.get(channel.key) ??
        finiteOr(spring.velocity, 0) * (Number(channel.to) - Number(channel.from) || 0),
      params,
      spring.restThreshold,
    ),
  );
  const length = Math.max(2, ...series.map((values) => values.length));

  const sampled: MoveKeyframes = {};
  channels.forEach(({ key, unit }, index) => {
    const values = series[index];
    sampled[key] = Array.from({ length }, (_, i) => {
      const value = values[Math.min(i, values.length - 1)];
      return unit ? `${value}${unit}` : value;
    });
  });

  const controls = engine.play(host, sampled, {
    config: {
      duration: (length - 1) * SIMULATION_TICK_RATE,
      easing: 'linear',
      delay: config.delay,
      disabled: false,
      iterations: 1,
    },
    delay: config.delay,
    onDone: options.onDone,
  });
  if (!controls) return controls;

  const source: VelocitySource = {
    channelVelocity: (key) => {
      const values = series[channels.findIndex((channel) => channel.key === key)];
      const index = Math.floor((controls.currentTime - config.delay) / SIMULATION_TICK_RATE);
      const a = values?.[index];
      const b = values?.[index + 1];
      if (typeof a !== 'number' || typeof b !== 'number') return 0;
      return ((b - a) * 1000) / SIMULATION_TICK_RATE;
    },
  };
  return Object.assign(controls, source);
}

/** One spring per channel, in the channel's own units, so velocity carries over exactly. */
function simulate(
  { key, from, to }: Channel,
  velocity: number,
  params: SpringParams,
  restThreshold: number | undefined,
): (number | string)[] {
  if (typeof from !== 'number' || typeof to !== 'number') return [from, to];

  const fine = key === 'opacity' || key.startsWith('scale');
  const rest = Math.max(fine ? 0.001 : 0.05, finiteOr(restThreshold, 0) * Math.abs(to - from));
  const state = { position: from, velocity };
  const values: number[] = [];
  const dt = 1 / 60;

  for (let i = 0; i < SIMULATION_MAX_ITERATIONS; i += 1) {
    let value = state.position;
    if (key === 'opacity') value = Math.min(1, Math.max(0, value));
    else if (fine || key === 'blur') value = Math.max(Math.min(0, from, to), value);
    values.push(value);
    // Sub-stepped so that an inherited velocity is followed closely in the first frames.
    for (let step = 0; step < 8; step += 1) stepSpring(state, to, params, dt / 8);
    if (Math.abs(to - state.position) < rest && Math.abs(state.velocity * dt) < rest) break;
  }

  values.push(to);
  return values;
}

/** The value each named channel is rendering right now, running animations included. */
function readChannels(
  host: HTMLElement,
  view: Window,
  state: MoveKeyframeState,
  keys: readonly string[],
): Channel[] {
  const css = view.getComputedStyle(host);
  const inline = readTransformState(host);
  const rendered = readRenderedTransform(host);
  const [scaleX = 1, scaleY = scaleX] = individual(css.scale).map(Number);
  const rotation = finiteOr(parseFloat(individual(css.rotate)[0] ?? ''), 0);

  const current: Record<string, number> = {
    x: rendered?.translateX ?? inline.translateX,
    y: rendered?.translateY ?? inline.translateY,
    scaleX: (rendered?.scaleX ?? inline.scaleX) * scaleX,
    scaleY: (rendered?.scaleY ?? inline.scaleY) * scaleY,
    rotate: nearestTurn((rendered?.rotate ?? inline.rotate) + rotation, inline.rotate),
    rotateX: inline.rotateX,
    rotateY: inline.rotateY,
    opacity: finiteOr(parseFloat(css.opacity), 1),
    blur: finiteOr(parseFloat(/blur\(([^)]+)\)/.exec(css.filter ?? '')?.[1] ?? ''), 0),
  };
  current['scale'] = current['scaleX'];

  return keys.map((key) => {
    const to = state[key]!;
    if (key in current) return { key, from: current[key], to, unit: '' };

    const value = String(
      (css as unknown as Record<string, unknown>)[key] ?? css.getPropertyValue(key),
    );
    const px = /^(-?[\d.]+)px$/.exec(value);
    if (px && typeof to === 'number') return { key, from: Number(px[1]), to, unit: 'px' };
    return { key, from: value || to, to, unit: '' };
  });
}

function individual(value: string | undefined): string[] {
  return value && value !== 'none' ? value.trim().split(/\s+/) : [];
}

/** The matrix only gives -180…180; keep the turn count the inline style recorded. */
function nearestTurn(degrees: number, reference: number): number {
  return degrees + 360 * Math.round((reference - degrees) / 360);
}

/**
 * Returns the write that leaves every channel *not* being animated where it is rendered and zeroes
 * the animated ones, so the keyframes that follow are absolute.
 */
function placement(host: HTMLElement, keys: readonly string[]): () => void {
  const view = host.ownerDocument.defaultView!;
  const css = view.getComputedStyle(host);
  const inline = readTransformState(host);
  const rendered = readRenderedTransform(host);
  const [sx = 1, sy = sx] = individual(css.scale).map(Number);
  const rotation = finiteOr(parseFloat(individual(css.rotate)[0] ?? ''), 0);
  const next = { ...inline };

  if (rendered) {
    if (!inline.translateXCss) next.translateX = rendered.translateX;
    if (!inline.translateYCss) next.translateY = rendered.translateY;
    next.scaleX = rendered.scaleX * sx;
    next.scaleY = rendered.scaleY * sy;
    next.rotate = nearestTurn(rendered.rotate + rotation, inline.rotate);
  }

  if (keys.includes('x')) {
    next.translateX = 0;
    delete next.translateXCss;
  }
  if (keys.includes('y')) {
    next.translateY = 0;
    delete next.translateYCss;
  }
  if (keys.includes('scale') || keys.includes('scaleX')) next.scaleX = 1;
  if (keys.includes('scale') || keys.includes('scaleY')) next.scaleY = 1;
  if (keys.includes('rotate')) next.rotate = 0;
  if (keys.includes('rotateX')) next.rotateX = 0;
  if (keys.includes('rotateY')) next.rotateY = 0;

  return () => {
    host.style.translate = '';
    host.style.scale = '';
    host.style.rotate = '';
    const transform = formatTransform(next);
    // Written even at identity: an empty transform would make the engine animate `translate`,
    // which a stylesheet `transform` would then add to.
    host.style.transform = transform === 'none' ? 'translate(0px, 0px)' : transform;
    externallyPositioned.add(host);
  };
}
