# Spec 028 — Fluid motion: grab, redirect, release without a seam

- **Status:** in-progress (approved by the maintainer 2026-12-22, decisions D1–D5 as recommended)
- **Created:** 2026-12-22
- **Last updated:** 2026-12-22
- **Breaks public API:** no signature breaks; **yes, observable behaviour changes** (D1, and `moveDrag`, which is experimental)
- **Related:** `docs/v2/DECISIONS.md` O08 and X02; `docs/v2/SDD.md` §14–15; `docs/v2/plans/1.7-gestures.md`; specs 014, 020, 026

## Problem / motivation

A real consumer (andriipap.dev: Angular 21, zoneless, SSR) needs a card that expands into a modal and
can be reversed mid-flight, and a bottom sheet dismissible by dragging. Motion in 1.7.0 loses
velocity or position at each handover. These are the two concrete uses O08 asks for.

## Confirmed on `bcf00c8`

Temporary probes, nine of nine failing (they become the real regression tests, per PR):

| #   | Observed                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `{ y: [0, 100] }` with 100/10: keyframes peak at exactly 100, then fall to 97.86                                                                                                                                               |
| 2   | Release passes no velocity to the spring; a 600 ms pause still flings; `pointercancel` starts a release animation; `touch-action` is unset before pointer-down and authored `pinch-zoom` is cleared to `''`; a 1 px move drags |
| 4   | `validateSpring` returns `{}` for `{ dampingRatio, response }`                                                                                                                                                                 |
| 7   | `keydown` Enter on `<button moveWhileTap>` plays nothing                                                                                                                                                                       |

Confirmed by reading, the API being absent: 3 (no `jump`/`setVelocity`), 5 (`animate()` needs arrays),
8 (reduced motion always jumps). Item 6 computed: 247/31.4 generates 883 ms of frames and passes
95 % at 317 ms.

## Decisions for the maintainer

| ID  | Question                                                                    | Recommendation                                                                                                                                                                               |
| --- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Overshoot: fix by default, or opt-in?                                       | **Fix**, with a changelog note. The clamp is a defect (`moveSpringValue` already overshoots). The default 100/10 will visibly overshoot by 14.6 %; `damping: 20` keeps a no-overshoot motion |
| D2  | Item 6: how to finish sooner?                                               | **Opt-in `MoveSpring.restThreshold`** (fraction of travel; default 0.001 = today). `finished` keeps its contract; no new member on `AnimationControls`, so consumer mocks still compile      |
| D3  | Item 8: extend SDD §15 with `reducedMotion: 'fade'`?                        | **Yes**, opt-in, `'instant'` stays the default. Needs explicit approval                                                                                                                      |
| D4  | `moveDrag` release: own frame loop instead of the engine's WAAPI keyframes? | **Yes**. Independent X/Y velocity, a flick with zero travel, and catching mid-flight need live state. Cost: release runs on the main thread                                                  |
| D5  | Release PR `angular-movement#135` (1.7.1, spec 026 fixes) is open           | **Merge it before the first `feat:` here**, otherwise those fixes ship inside 1.8.0                                                                                                          |

## Proposed solution

All names additive. SSR: no frames, no listeners that touch the DOM on the server.

### 1. Keyframe springs overshoot (stable, D1)

`x`, `y`, `rotate`, `rotateX`, `rotateY` follow the real position, below 0 and above 1. `scale*` and
`blur` are floored at 0, `opacity` stays in [0, 1], other properties keep today's [0, 1] clamp.

### 4. Designer spring parameters (stable)

```ts
moveSpring = { dampingRatio: 1, response: 0.4 }; // response in seconds → 246.7 / 31.4 at mass 1
```

Added to `MoveSpring`, so it works everywhere a spring is accepted. `stiffness = mass·(2π/response)²`,
`damping = mass·4π·ratio/response`. If either new key is present it wins over `stiffness`/`damping`,
with a development warning when both forms are mixed (a union type would break
`interface … extends MoveSpring`). A missing one of the pair is derived from that site's default.
Current defaults stay and get documented: keyframes 100/10, `moveSpringValue` 170/26, `moveDrag` 500/30.

### 2. `moveDrag` release (experimental, stays experimental)

- Velocity over the samples of the last 100 ms before release; 0 after a pause.
- Release integrates X and Y as separate springs from that velocity (D4). It stays registered as the
  host's active player, so `MoveAnimator.set()`/`clear()` still cancel it.
- `pointercancel` and lost capture settle into constraints/snap with zero velocity and no projection.
- `touch-action` is set when the directive initialises or the axis changes (`x` → `pan-y`,
  `y` → `pan-x`, both → `none`). An authored `touch-action` wins. `user-select` is restored exactly.
- New input `moveDragThreshold` (px, default 3). Under it: no movement, capture or drag outputs, and
  the click reaches its target. Catching a releasing element starts at once.
- Behaviour changes: a tap no longer emits `moveDragStart`/`End`; `whileDrag` starts at the threshold.
- Nice to have, only if small: `moveDragProjection`, progressive edge resistance.

### 3. `moveSpringValue` takeover (stable)

```ts
const y: MoveSpringSignal = moveSpringValue(target); // MoveSpringSignal extends Signal<number>
y.jump(120); // set now, velocity 0, no frames — follow a finger 1:1
y.setVelocity(800); // units/s; (re)starts toward the current source value
```

A later source change also animates from the jumped position. With disabled or reduced motion,
`setVelocity` lands on the target.

### 5. Target-only animate (stable)

```ts
animator.animate(el, { y: 0 }, { spring: { dampingRatio: 1, response: 0.4 } });
```

A `MoveKeyframeState` overload. Each channel starts from the rendered value (running animation
included). With a spring, each numeric channel keeps the velocity of a running **library spring or
drag release**; tweens, CSS animations and non-px targets start with zero velocity. `rotateX`/`rotateY`
of a non-library animation cannot be read back and start from the inline value.

### 6. Rest threshold (stable, D2)

`restThreshold` applies to precomputed springs: rest once remaining distance and per-frame movement
are both under that fraction of the travel. Default output is unchanged.

### 7. Keyboard press (stable)

`moveWhileTap` also plays on Enter/Space keydown on `button`, `summary`, button-like `input`, and
Enter on `a[href]`; releases on keyup or blur; ignores repeat; never calls `preventDefault()`.

### 8. `reducedMotion: 'fade'` (stable, D3)

```ts
provideMovement({ reducedMotion: 'fade' });
```

Optional on `MovementConfig`. Under OS reduced motion only, entrance and exit (`move`, `moveEnter`,
`moveLeave`, `[moveAnimation]`, presence, `MoveAnimator`) become a 150 ms opacity change with movement
applied instantly. Hover, tap, focus, drag, scroll, parallax, text and loops stay instant.
`disabled: true` stays instant.

## Investigated, not committed

- **CSS lengths under springs:** strings on keys outside the known transform/opacity/blur set hold the
  start and switch at the end (`getInterpolated`). Proposal: interpolate matching units, warn
  otherwise. Separate approval.
- **Layout distortion:** prototype child/`border-radius` correction and compare with animating
  `top/left/width/height`; record measurements in `docs/v2/evidence/`. No API.

## Out of scope

Motion/Framer parity, multi-touch, sound/haptics, sheet or modal components, new runtime
dependencies, promoting `moveDrag`, publishing, bumping versions.

## Acceptance criteria

- [ ] 1: 100/10 on `[0, 100]` peaks at 114.6 ± 0.5 px; critically damped frames are identical to
      today's; opacity never leaves [0, 1]; string/`calc()` values overshoot too.
- [ ] 2: initial release velocity equals the measured pointer velocity (± 5 %) per axis. In all three
      browsers, with `{ dampingRatio: 1, response: 0.4 }` and momentum, mean speed over the first
      32 ms is within ± 15 % (computed: +12 %). The default 500/30 accelerates toward the projected
      target (computed: +63 %); this is documented, not hidden.
- [ ] 2: pause → no fling; cancel → no fling; authored styles restored; a tap still clicks;
      vertical touch scrolling works on `moveDrag="x"` (Chromium CDP touch).
- [ ] 3: follow 1:1, release at 800 px/s, `jump` mid-flight: no position discontinuity.
- [ ] 4: ratio 1 / response 0.4 → 246.7 / 31.4, in keyframe, live and drag paths.
- [ ] 5: calling it at any sampled moment of a running animation moves ≤ 1 px in the next frame beyond
      what velocity explains.
- [ ] 6: opt-in threshold resolves `finished` earlier; default frames unchanged; never rejects.
- [ ] 7 and 8 as described (or their rejection recorded here).
- [ ] Each change has a regression test seen failing first.
- [ ] SSR, zoneless, `disabled: true` and live reduced-motion changes are covered for every new path.
- [ ] `pnpm test:coverage`, `ng lint`, `pnpm build`, `pnpm api:check` (snapshot updated on purpose),
      `pnpm docs:verify`, `pnpm mcp:snapshot` + `mcp:test`, `pnpm pack:check`, `pnpm validate:consumer`,
      `pnpm e2e` on Chromium, Firefox, WebKit.
- [ ] CHANGELOG, `docs/ai/STATE.md`, ARCHITECTURE, docs pages and `@stability` tags updated; O08
      recorded in DECISIONS; SDD §15 updated if D3 is approved.
- [ ] Demo sheet: drag, flick, catch, reverse, plus a button and Escape doing the same.
- [ ] Not tested on a physical phone is stated in the evidence and the PR.

## Implementation plan

PR 1 shipped alone; at the maintainer's request (2026-12-22) items 2–9 ship in one PR, `feat(movement):`/`fix(movement):`, in this order:

- [x] 1. `engines/spring-player.ts`, `keyframe-composer.ts`, `css-value.ts` — overshoot.
- [x] 2. `directives/move-drag.directive.ts` — velocity, release loop, cancel, styles, threshold.
- [x] 3. `values/move-values.ts` — `MoveSpringSignal`.
- [x] 4. `presets/presets.types.ts`, `engines/spring-step.ts`, `validateSpring` — ratio/response.
- [x] 5. `engines/move-animator.service.ts`, `spring-player.ts` — target-only animate.
- [x] 6. `spring-player.ts` — `restThreshold`.
- [x] 7. `directives/move-tap.directive.ts` — keyboard.
- [x] 8. `tokens/movement.tokens.ts`, `animation-engine.service.ts`, directives — fade.
- [x] 9. `src/app/pages/demos/` sheet demo, e2e, docs, investigation notes.

## Verification notes

Probes run 2026-12-22 with `ng test movement --include='**/zz-probe.spec.ts'` (9 failed), then removed
from the tree. Spring speeds and timings above are numeric simulations, not browser measurements.

PR 1: the overshoot block in `spring-player.spec.ts` was seen failing (peak 100, not > 114.1) before
the fix. An authored negative scale (`scaleX: [1, -1]`) is kept; only an overshoot is floored.

Items 2–9, 2026-12-22:

- Not met as written: the release-speed check (± 15 % over 32 ms) is a unit test with stepped frames,
  not a measurement in three browsers. Not tested on a physical phone.
- Not done: `moveDragProjection` and progressive edge resistance (nice to have).
- Investigations: CSS-length springs still switch at the end for keyframe arrays; the target-only
  `animate()` does interpolate px lengths. Layout distortion was not prototyped or measured.

## Follow-ups

- CSS-length springs and layout correction, per the investigation results.
