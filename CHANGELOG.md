# Changelog

## [1.9.1] - 2026-12-30

**Full changelog:** [v1.9.0...v1.9.1](https://github.com/Andersseen/angular-movement/compare/v1.9.0...v1.9.1)

### Fixed

- **`moveStagger` no longer makes a new row wait for the whole list.** The delay counted every child, also
  the ones already at rest, so row 41 of a list with a 50 ms step stayed invisible for 2 seconds. Only the
  children that enter together are staggered now, with `moveEnter`, `[move]`, `moveAnimation` and
  `moveVariants`, in `@for` and `*movePresenceFor`. The first load is unchanged. Exits follow the same rule:
  one removed row leaves at once, and rows removed together cascade.

### Commits in this release

#### Bug Fixes

* **movement:** stagger only the children that enter or leave together ([#177](https://github.com/Andersseen/angular-movement/issues/177)) ([6a13aba](https://github.com/Andersseen/angular-movement/commit/6a13abaeda771d68c17d88a28cc02311f1911233))

## [1.9.0] - 2026-12-24

**Full changelog:** [v1.8.1...v1.9.0](https://github.com/Andersseen/angular-movement/compare/v1.8.1...v1.9.0)

### Added

- **`provideMovement({ hydratedEntrances: 'skip' })`** for server-rendered applications. Content that the
  visitor already saw in the server's HTML no longer disappears and enters again after hydration, also in
  `@defer` blocks that hydrate later. It covers `moveEnter`, `[move]`, `[moveAnimation]`, `moveInView` and
  `moveText`. What is further down still enters when it is reached. The default, `'play'`, is unchanged.

### Changed

- **What is leaving is `inert`.** While `*movePresence` or `*movePresenceFor` plays the leave animation,
  the elements on their way out no longer take focus, clicks or keys, and screen readers skip them. Before,
  pressing Enter on a panel that was closing clicked its buttons again. It is undone if the element is shown
  again. If focus was inside, the browser moves it to the page as soon as closing starts, not when the
  element is removed: give it back to the control that opened it when you close.
- **Interrupted animations continue from what is on screen** instead of jumping to one end first. It
  applies to `moveVariants`, `moveAnimation`, `moveWhileHover`, `moveWhileTap` and `moveWhileFocus`, to
  what is shown again while `*movePresence` or `*movePresenceFor` is removing it, and to what closes while
  it is still entering. Animations that are not interrupted play as before.
  - Leaving a hover, press or focus goes straight back to rest, without replaying the steps between.
  - A property the new state does not name finishes its way.
  - An element that is shown again goes back with the timing of its leave animation; before, it reappeared
    at once.

### Fixed

- **`moveInView` children of `moveStagger` cascade.** They ignored the stagger and all started at once,
  including in the README example. Children that scroll into view together are staggered among themselves
  (`first`, `last` and `center`), and the delay is added to `moveDelay`. A child that appears alone starts
  at once, however long the list is.
- **`moveText` no longer divides words at the end of a line.** With `moveTextSplit="chars"` a line could
  break between any two letters. Lines now break where they do without the directive, in both split
  modes.
- **`moveText` in Firefox with a screen reader.** The spaces between hidden letters were exposed on their
  own, so Orca read a heading, link or button of several words as one space. All visible content is now
  inside a single `aria-hidden` container. If your CSS or tests selected `[moveText] > span`, the
  characters are two levels deeper.
- **`moveLayout` no longer restarts a running animation in Safari when nothing moved.** WebKit advances
  an animation between two measurements of the same render, so on a busy page an unrelated render could
  read a few pixels of false movement and start the animation again from where it was.

### Commits in this release

#### Features

- **movement:** add hydratedEntrances to keep server-painted content still ([7a7cba9](https://github.com/Andersseen/angular-movement/commit/7a7cba99ea5046bcef693c0fe71204a0cf38433f))

#### Bug Fixes

- **layout:** keep a running FLIP when a render moved nothing on WebKit ([a0831e0](https://github.com/Andersseen/angular-movement/commit/a0831e06bed804062b40aa704c6a4a35def6c5c7))
- **movement:** continue interrupted animations from what is on screen ([044186d](https://github.com/Andersseen/angular-movement/commit/044186d59f7a2421255a178b0e964df4fbdd3bf3))
- **movement:** make leaving elements inert ([3f8eed8](https://github.com/Andersseen/angular-movement/commit/3f8eed87ca6f9bd44454c953093252b030055fd9))
- **movement:** stagger moveInView children and keep moveText words whole ([97aa57c](https://github.com/Andersseen/angular-movement/commit/97aa57c6bfa94eef75aec93b3df7c54bceb03857))
- **movement:** stagger moveInView children and keep moveText words whole ([#157](https://github.com/Andersseen/angular-movement/issues/157)) ([d8d35e6](https://github.com/Andersseen/angular-movement/commit/d8d35e6cac3407925a77ec9867fa5295c7c39a35))

## [1.8.1] - 2026-12-23

**Full changelog:** [v1.8.0...v1.8.1](https://github.com/Andersseen/angular-movement/compare/v1.8.0...v1.8.1)

**Highlights.** Applications only download the parts they use: importing one directive adds
12 kB gzipped instead of 32 kB. `moveText` keeps the text of named elements readable, springs cannot
diverge at any frame rate, and `provideMovement({ disabled: true })` reaches everything. No API was
added or removed.

### Changed

- **`provideMovement({ disabled: true })` wins over `moveDisabled="false"`**, as its documentation
  already said. If you relied on the attribute to keep one element animating, leave the global flag off
  and set `moveDisabled` where you do not want motion.
- **`moveTransform()` rejects ranges it cannot interpolate.** A `NaN` or infinite value in the input or
  numeric output range throws and names the position, instead of returning `NaN` later. A `NaN` source
  keeps the last output (with a development warning) instead of producing `NaN`.
- **Loops, scroll-linked and parallax motion follow the reduced-motion setting while running**, instead
  of only when they start.
- `onDone` of an animation with per-property easings runs once, after the last property, instead of
  after the first group.
- `moveText` no longer invents an `aria-label` for grouping roles such as `region`; it exposes the text
  through its hidden copy, so no extra landmark appears.

### Fixed

- **Unused directives are removed from application bundles.** A top-level array spread in the
  definition of `MOVEMENT_DIRECTIVES` made bundlers keep every directive whatever was imported. Measured
  on production builds, gzipped: one directive 32.1 → 12.2 kB, hover and tap 32.1 → 13.3 kB,
  `moveValue` and `moveTransform` 34.0 → 4.8 kB, a page combining seven directives and a spring
  35.5 → 22.1 kB. CI now has a budget for each.
- `moveText` on an element its author named (`<p aria-label="…">`, `aria-labelledby`, a named `region`)
  hid its own text from assistive technology. The name is kept and the text stays readable behind it.
- `moveText` puts the original nodes back when it is destroyed, and leaves an empty host alone.
- Springs that needed more than the allowed sub-steps could still diverge, and lightly damped stiff
  springs gained energy at uneven frame rates. Both spring paths now switch to the exact solution of the
  spring equation whenever a plain step is not stable; ordinary springs keep their exact frames.
- `moveTransform()` reads CSS numbers: `'.2rem'`, `'+1px'`, `'-.5px'` and `'1e2px'` interpolate instead
  of switching at the midpoint, and malformed ones (`'1.2.3px'`) are no longer half-read.
- The kill switch now covers `moveScroll`, `moveParallax`, smooth scrolling and the `moveWhileDrag`
  lift, and `moveInView`/`moveText` content is visible at once instead of after it enters the viewport.
- Hover, tap and focus release their styles when motion is turned off in the middle of the gesture.
- `move`, `moveEnter` and `moveAnimation` no longer start an animation on an element destroyed in the
  same tick.
- `*movePresenceFor` no longer throws when the list contains the same item twice.
- `SmoothScrollService.scrollTo()` jumps to the position under reduced motion instead of doing nothing.
- `moveVariants` reads the reduced-motion setting for every transition, and `moveParallax` follows
  changes to its speed and axis.

### Commits in this release

#### Bug Fixes

- **movement:** production hardening, tree shaking and accessible text ([#147](https://github.com/Andersseen/angular-movement/issues/147)) ([206eb6a](https://github.com/Andersseen/angular-movement/commit/206eb6ad4bec31f070ca4a0d99bcb4ce521fc7f6))

## [1.8.0] - 2026-12-22

**Full changelog:** [v1.7.0...v1.8.0](https://github.com/Andersseen/angular-movement/compare/v1.7.0...v1.8.0)

### Added

- **Designer spring parameters.** `moveSpring = { dampingRatio: 1, response: 0.4 }` (response in
  seconds) everywhere a spring is accepted, converting to `stiffness = mass·(2π/response)²` and
  `damping = mass·4π·ratio/response`. It wins over `stiffness`/`damping`, with a development warning
  when both are given. Current defaults are unchanged: keyframes 100/10, `moveSpringValue` 170/26,
  `moveDrag` release 500/30. _(minor)_
- **`moveSpringValue()` can be grabbed.** It now returns `MoveSpringSignal` (still a
  `Signal<number>`) with `jump(value)` and `setVelocity(unitsPerSecond)`. _(minor)_
- **`MoveAnimator.animate(el, { y: 0 })`** — a target-only form that starts from the rendered value
  and, with a spring, keeps the velocity of a running library spring or drag release. _(minor)_
- **`MoveSpring.restThreshold`** — opt in to let a precomputed spring finish (and `finished`
  resolve) sooner. _(minor)_
- **`provideMovement({ reducedMotion: 'fade' })`** — under OS reduced motion, entrance and exit
  animations become a 150 ms opacity change instead of an instant jump. `'instant'` stays the
  default. _(minor)_
- `moveWhileTap` also plays on Enter/Space for buttons, `summary` and button-like inputs, and on
  Enter for links. It never prevents the default action. _(minor)_
- `moveDrag` (experimental): `moveDragThreshold` input (default 3 px), and `velocityX`/`velocityY`
  (px/s) on its events. A new bottom sheet demo at `/demos/sheet`. _(minor)_

### Changed

- **`moveDrag` release (experimental).** Velocity is measured over the last 100 ms (0 after a pause)
  and handed to independent X and Y springs, run frame by frame instead of through WAAPI.
  `pointercancel` and lost capture settle without flinging. A press that moves less than the
  threshold is a tap: no drag events, and the click reaches its target. `touch-action` is set from
  the axis before any gesture (`x` → `pan-y`, `y` → `pan-x`); an authored value is kept. _(minor)_

- **Underdamped springs now overshoot.** `moveSpring` stopped translation, rotation and scale at
  their target, held them there and then let them dip back; `moveSpringValue()` already overshot with
  the same numbers. Precomputed springs now follow the simulated position, so the default 100/10
  passes its target by about 15 % (`y: [0, 100]` peaks near 114.6 px). For motion that stops at the
  target, raise the damping — `{ damping: 20 }` with the default stiffness. `opacity` stays in
  [0, 1], `blur` and `scale` never go below zero on an overshoot, and other properties are unchanged.
  Critically damped springs produce the same frames as before. _(minor)_

### Fixed

- Springs no longer diverge. `moveSpringValue()` and `moveSpring` (precomputed keyframes) took one
  explicit integration step per frame, so a stiff or light spring — e.g.
  `{ stiffness: 500, damping: 30, mass: 0.2 }` — grew without bound at 60 fps and reached `NaN` when
  frames were throttled; the precomputed path produced up to ten seconds of keyframes flickering
  between the start and end values. Both paths now sub-step when one step would be unstable.
  Well-conditioned springs (the defaults included) take exactly the same steps as before. _(patch)_
- `moveSpringValue()` no longer runs frames forever on a `NaN`/`Infinity` source: it holds its last
  finite value and resumes when the source is finite again. A non-finite starting value jumps to the
  first finite target. Invalid `stiffness`/`mass` (≤ 0 or non-finite) and `damping` (< 0 or
  non-finite) fall back to the defaults with a development warning instead of producing `NaN`;
  `precision`/`restSpeed` below `1e-6` are raised to it so a value always comes to rest. _(patch)_
- `moveSpringValue()` honours `provideMovement({ disabled: true })` — documented as turning every
  animation into an instant jump — and a reduced-motion preference turned on while a spring is moving
  (it lands on the target on the next frame). _(patch)_
- `moveText` on a generic host (`<p>`, `<span>`, `<div>`) hid its text from assistive technology:
  the glyphs are `aria-hidden` and the replacement `aria-label` is not allowed on those roles. In
  Chromium, Firefox and WebKit the accessibility tree showed an empty paragraph. Such hosts now keep
  a visually hidden copy of the text; headings, buttons, links and elements with a nameable `role`
  keep `aria-label`. An author's own `aria-label` is no longer overwritten or removed. _(patch)_
- `<h2 moveText>` (bare attribute) now type-checks under `strictTemplates` and means `fade-up`. _(patch)_
- **Experimental** `SmoothScrollService` / `moveSmoothScroll`: no longer schedules a frame every
  ~16 ms while idle (it now runs only while there is motion); leaves pinch-zoom (ctrl+wheel) and
  horizontal wheels to the browser; converts line- and page-mode wheel deltas (Firefox mouse wheels)
  to pixels; a new touch, a keyboard/programmatic scroll or another wheel stops a fling instead of
  stacking momentum loops; and wheel/touch go back to native scrolling when reduced motion is turned
  on after `init()`. _(patch)_

### Release tooling

- The release workflow rejects an open Release PR whose version is not above the released one (the
  duplicate left behind when a Release PR is merged while an earlier push's release-please is still
  running, as with #132), before writing any release metadata.

### Commits in this release

#### Features

- **movement:** grab, redirect and release motion without a seam ([5f3bf2a](https://github.com/Andersseen/angular-movement/commit/5f3bf2a70e2cbf5f0583a15774279ee42839a0f7))
- **movement:** grab, redirect and release motion without a seam ([17ad3d1](https://github.com/Andersseen/angular-movement/commit/17ad3d1b3df81cdcc51fc1a83b1e613d55972fee))
- **movement:** let underdamped keyframe springs overshoot ([7c4b71b](https://github.com/Andersseen/angular-movement/commit/7c4b71ba8d496daa0c6ee3a9f6023cc28f5012e0))
- **movement:** let underdamped keyframe springs overshoot ([f3ed0ae](https://github.com/Andersseen/angular-movement/commit/f3ed0aedba96e4d500a7073abd57b63e9c5bd423))

#### Bug Fixes

- **movement:** keep moveText readable on generic hosts ([f64a5f1](https://github.com/Andersseen/angular-movement/commit/f64a5f152ecaf1f8498e0162ee22bb2f04b3707b))
- **movement:** keep springs stable and finite under any input ([447bcd5](https://github.com/Andersseen/angular-movement/commit/447bcd5638bbda2c259fb63e08fc4cf6f0878267))
- **movement:** production quality gate — stable springs, readable moveText, quiet smooth scroll ([e072a27](https://github.com/Andersseen/angular-movement/commit/e072a278e6e6338af880b4828723809dd2492a0b))
- **movement:** record MoveSpringSignal in the contract inventory and refresh the MCP snapshot ([433d33c](https://github.com/Andersseen/angular-movement/commit/433d33c467ea7f865ef0f66b339b7bcd1ed794f1))
- **movement:** stop smooth-scroll idle frames and leave native input alone ([6cd253f](https://github.com/Andersseen/angular-movement/commit/6cd253f14c4c8dd67ae58ce3b476e5956e0a6e22))

## [1.7.0] - 2026-12-05

**Full changelog:** [v1.6.1...v1.7.0](https://github.com/Andersseen/angular-movement/compare/v1.6.1...v1.7.0)

### Added

- **Experimental:** `injectMotionScope()` — component-owned orchestration. `run()` composes steps with
  `await` / `Promise.all`, `stagger`, `delay` and `wait`; a cancelled, superseded or destroyed run never
  executes its next stage, and resolves with `completed` / `cancelled` / `failed`. Stable APIs and
  `AnimationControls.finished` are unchanged. _(minor)_
- Motion Lab demo `/demos/orchestration` and the "Coordinating motion" guide.

### Fixed

- WebKit could write the _first_ keyframe when a delayed `translate` animation finished after its
  siblings (`moveDelay`, `moveStagger`), leaving the element invisible or offset. The engine now detects
  that result and commits the end keyframe. Reproduced in Playwright WebKit, not in real Safari. _(patch)_
- String values for `x` / `y` (`'-50%'`, `'2rem'`, `calc()`) produced `NaNpx` keyframes, so the
  animation ran without moving. Units are now preserved; `rotate`, `scale` and `blur` strings follow
  the same contract, springs interpolate them instead of jumping at the end, and malformed values
  warn instead of emitting `NaN`. _(patch)_
- `moveText` split by code point, breaking joined emoji, skin tones, flags and combining accents. It
  now splits by grapheme cluster. _(patch)_
- A leave inside `*movePresence` / `*movePresenceFor` read `moveDisabled` as it was when the element
  **entered**. With `[moveDisabled]="!changed()"` (skip the entrance of server-rendered content after
  hydration) the outgoing element was then removed with no exit at all. `moveAnimate` / `[move]`,
  `moveLeave`, `[moveAnimation]` and `moveVariants` now read `moveDisabled`, the exit inputs and
  `prefers-reduced-motion` when the element leaves, after the change-detection pass that removed it
  has refreshed its bindings. A leave started and revived within the same tick no longer starts an
  exit animation at all. _(patch)_
- Development builds now warn (`[Movement] [moveEnter] changed after the animation played…`) when the
  entrance input of a one-shot directive (`moveEnter`, `moveAnimate` / `[move]`, `moveInView`) changes
  after it played, instead of silently ignoring it. No effect in production builds. _(patch)_

### Docs

- Presence guide: skipping the entrance of server-rendered content after hydration while keeping its
  exit (compiled carousel example).
- Loops: SVG shapes need `transform-box: fill-box` for `scale` / `rotate`; prefer `scale` over
  animating geometry attributes such as `r`.

### Commits in this release

#### Features

- **movement:** add experimental scoped motion orchestration ([2d5d016](https://github.com/Andersseen/angular-movement/commit/2d5d0167e628277d1edb75bd6c09a9dacb213c1b))
- **movement:** scoped motion orchestration and composition ([3a20c96](https://github.com/Andersseen/angular-movement/commit/3a20c96a17baa84092f4ba3e9ba83a2f3da83bc2))

#### Bug Fixes

- **movement:** 1.7 production reliability and release integrity ([3baf7ec](https://github.com/Andersseen/angular-movement/commit/3baf7ec34b7b86cfb093228a13bfff731214ac52))
- **movement:** keep transform units and split text by grapheme cluster ([7a8fa77](https://github.com/Andersseen/angular-movement/commit/7a8fa77cddf87550bba2104d52a114857c3097d0))

## [1.6.0] - 2026-11-16

**Full changelog:** [v1.5.0...v1.6.0](https://github.com/Andersseen/angular-movement/compare/v1.5.0...v1.6.0)

### Fixed

- An animation that finished on an element that was not rendered (`display: none` on it or an
  ancestor — e.g. a column hidden by a media query) threw an uncaught `InvalidStateError` from
  `commitStyles()`; the animation was never cancelled, `finished` never resolved and the completion
  callback never ran. The end keyframe is now written inline instead, and `finished` always settles.
  _(patch)_

### Changed

- `moveWhileHover` now defaults to `'lift'` and `moveWhileTap` to `'press'`; neither input is
  required. `<button moveWhileHover moveWhileTap>` works, and both directives can be composed through
  `hostDirectives` without exposing the preset input (previously NG2019 / NG8008). Backwards
  compatible. _(minor)_

### Docs

- Common patterns: composing hover + tap in your own directive with `hostDirectives`, and why an
  element positioned with `translate` (a centred dialog) needs an inner wrapper for moving presets.

## [1.5.0] - 2026-10-31

**Full changelog:** [v1.4.0...v1.5.0](https://github.com/Andersseen/angular-movement/compare/v1.4.0...v1.5.0)

**1.6 — Layout motion and shared-element reliability (spec 021).** `moveLayout` stays experimental.
One additive experimental input (`moveLayoutScope`); no stable API changes. Evidence:
`docs/v2/evidence/1.6/`.

### Fixed

- `moveLayout`: a layout change that landed while a FLIP was running was lost and the items jumped
  (168 px in the reproduction). Measurement now continues mid-FLIP and the new animation starts from
  where the element is painted; the running one is replaced.
- `moveLayout`: scrolling the page or a scroll container between renders no longer reads as layout
  movement (spurious FLIP of the scroll distance).
- `moveLayout`: nested layout hosts no longer re-animate each other — a child measured during its
  parent's FLIP is measured against the parent's final layout.
- `moveLayout`: the host's own `translate`/`scale`/`rotate`/`transform` (stylesheet, committed hover
  scale, running animation) is inverted from computed style instead of only clearing the inline
  `transform`; a held hover scale is not a layout change.
- `moveLayout`: a replaced FLIP no longer leaks `transform-origin: 0 0`; every terminal path
  (finish, cancel, replace, disable, destroy) restores the original; a change back to the FLIP's
  start retires the stale animation; `prefers-reduced-motion` is re-read on every pass.
- Shared layout (`moveLayoutId`): the registry no longer retains DOM elements, is capped at 128
  entries, is dropped on viewport resize, and an id change is a new identity.

### Added

- `moveLayoutScope` (experimental input on `[moveLayout]`): namespaces `moveLayoutId` so regions that
  reuse a local id do not hand over to one another.
- `/demos/layout` scenarios: reflow (filter, columns, resize, nest), shared card/detail, and layout
  with presence. `docs/guides/layout` documents the supported geometry and limits.
- Tests: `e2e/layout-contract.spec.ts` (Chromium, Firefox, WebKit), `e2e/layout-perf.spec.ts`, and
  eight layout checks (dashboard, card/detail, layout + hover + drag) in the packed-tarball runtime
  validation for Angular 21 and 22. Contract inventory is now version-aware
  (`docs/v2/evidence/1.6/contracts.json`; the gate reads the newest).

### Known limitations

CSS-only size changes without an Angular render are not observed; 3D transforms, non-host ancestor
scale/rotation and content distortion inside a scaling layout host are not handled. RTL, sticky/fixed
ancestors, Linux WebKit and real Safari have no layout tests. See the contract inventory.

---

**1.5 — Reliability and repeated-interaction contract (spec 020).** No public API change: selectors,
inputs, outputs and exports are untouched (`pnpm api:check` unchanged). The previously planned
Router / View Transitions work is deferred to a later minor.

### Fixed

- `moveDrag` (experimental): every drag after the first drifted further from the pointer. The
  previous drag's displacement was read back as the base transform and then added again; each repeat
  jumped by the accumulated distance at press and again at release. The displacement is now stored
  once and the inline transform is always rewritten from `origin + displacement + gesture`.
- `moveDrag`: pressing during the release animation no longer snaps the element to a stale position —
  the new drag continues from the rendered position. A superseded release can no longer write after a
  newer interaction, and `lostpointercapture` now ends the drag.
- Animations that change only opacity/filter (the `moveWhileTap` / `moveWhileHover` leave animations,
  for one) no longer write a constant `transform` keyframe when the element has an inline transform.
  That keyframe pinned `transform` over a concurrently running animation (for example a drag release
  spring) and committed a stale value on finish.

### Added (tooling, not runtime)

- Runtime contract inventory (`docs/v2/evidence/1.5/contracts.json`) and its CI gate
  `scripts/check-contract-inventory.mjs`: every export, per behavioural dimension, tied to executable
  tests; unevidenced dimensions are reported as `NOT_TESTED`, never as passes.
- Repeated real-browser suites: `e2e/drag-repeat.spec.ts` (Chromium, Firefox, WebKit) and
  `e2e/repeat-contract.spec.ts` (hover, tap, variants, presence, layout, `MoveAnimator`).

**1.3 — Adoption, DX & Website (spec 016).** No runtime API change: the public barrel, selectors
and inputs are untouched (`pnpm api:check` unchanged). One internal fix, new docs and tooling.

### Fixed

- Website SEO: the ~90 prerendered documentation pages shipped the **site's** title and description
  in `og:*` / `twitter:*`, because Doqs writes a page's head after its Markdown loads, later than the
  navigation event the social tags were derived on. They are now derived right before the HTML is
  serialized (`BEFORE_APP_SERIALIZED`) and, in the browser, once the app is stable. `/demos` and
  `/templates` no longer reuse the home page's title and description.

- Release PR preparation normalizes the generated manifest with trusted Prettier tooling alongside
  the changelog, preventing compact Release Please JSON from failing CI (spec 019).

- `moveLayout`: a FLIP that is **cancelled** (preempted by a drag, `MoveAnimator.set()/clear()` or a
  newer animation) now releases its render suppression and restores `transform-origin`. Previously
  only a natural finish did, so the host could stop measuring and animating layout changes.
- Package README: the variants example bound `[moveAnimate]` on a `moveVariants` host (ignored there);
  it now uses `moveVariant`. The per-property easing note no longer claims a global fallback — only the
  transform channels share one easing.

### Added

- Website SEO and metadata: JSON-LD (`WebSite` + `SoftwareSourceCode` on the home page,
  `BreadcrumbList` on docs and demos), `og:image` size and alt text, `og:locale`, a generated
  `llms.txt` built from every page's own title and description, security and immutable-cache
  response headers (`public/_headers`), and e2e-static checks for all of it in the raw HTML.
- CI: the single ~10 minute serial job is split into parallel jobs (static, unit, library, site
  build, a 3-way sharded Chromium e2e, Firefox, WebKit, e2e-static on the shared build artifact, and
  the packed-package checks per Angular major from the peer range), with shared composite setup
  actions and a cached Playwright browser download. `build-and-test` remains the one required check.

- Website motion lab (spec 019): one responsive workbench across all 23 demos, with a dominant
  preview, independent desktop panels, grouped mobile selection, source tabs, replay/reset feedback
  and strict compilation of generated examples. Scoped smooth-scroll preview and refined homepage
  surfaces preserve Doqs and the library API. Website unit tests now run in regular CI.
- Website hero background: lazy native WebGL "ghost fibres" — layered ribbons of dotted strands
  through a shallow depth of field, a cursor lens, an unfurling intro, bounded density/resolution,
  static reduced motion, offscreen suspension and complete resource cleanup; no new dependency.
- Website: full-viewport landing (scroll story, "why" carousel, `moveLoop` marquee, bento use
  cases, templates section), the "aubergine & ember" palette, a sticky documentation TOC and an
  "edit this page / report an issue" footer on every documentation page.

### Documentation

- Every directive, `moveValue` / `moveTransform` / `moveSpringValue`, `MOVEMENT_CONFIG` and
  `MOVEMENT_DEFAULTS` now open their JSDoc with a one-line summary, so the generated API reference
  says what each symbol does instead of repeating the stability sentence. Comments only: the API
  surface is unchanged (`api-report.txt` gains doc comments, no declarations).

- `movement-migrate` (`projects/movement-migrate`, private, not published): read-only assessment of
  legacy `@angular/animations` usage using the TypeScript compiler API and Angular's template parser.
  Classifies triggers as automatic candidate / partial / manual / keep-native with file spans and
  reasons. Writes nothing.
- `pnpm validate:consumer:runtime`: prerenders, hydrates and **executes** the packed tarball in Chromium
  on Angular 21 and 22 (SSR output, hydration, event replay, real animations, presence, reduced motion,
  teardown, no-JS). CI job `consumer-runtime`.
- Docs: "Choose the right tool" (CSS vs native `animate.enter/leave` vs Movement vs WAAPI), "Choose an
  API" (one-shot vs reactive matrix), "Migrate from legacy animations" recipes, "Accessibility &
  troubleshooting". Grouped docs navigation, quick find, mobile menu, heading anchors with copyable
  links, previous/next from one nav model, per-route page titles.
- Site: interactive homepage showcase built only from stable APIs, honest positioning and use-case
  sections; shared `CodeBlock` with real copy-to-clipboard, live-region feedback and a tokenizer-based
  highlighter (no `innerHTML`, no sanitizer bypass).
- MCP guidelines: one-shot vs reactive, leave/presence ownership (the package version is unchanged).
- `docs:check` now scans every docs page, the home sections and all READMEs for unknown `move*`
  identifiers and rejects known-wrong patterns (variants + `moveAnimate`, the old easing claim, an
  advertised `npx movement-migrate`).
- Future planning documentation in `docs/v2/`: implementation-backed 1.2 audit, 1.3–1.9 release
  plans, conditional 2.0 SDD, migration strategy, validation gates and decision register. Planning
  only; no runtime, public API, package version or historical spec changes.
- Site e2e: clipboard, docs navigation, mobile menu, theme persistence, overflow at 360/768/1280 and
  axe (WCAG 2.1 AA) in both themes.

### Changed

- **Repo toolchain** (dependabot #76, #80, #81, #82, #84 folded into this PR): Angular 22.2 (site, ng-packagr 22,
  angular-eslint 22), Analog 2.9, Vite 8, Vitest 5, `@voltui/components` 1.2, commitlint 21, ESLint 10.12.
  TypeScript is held at 6.0 — #82 proposed 7.0, which ng-packagr and typescript-eslint do not support yet.
  The published peer range is unchanged (`^21.2.0 || ^22.0.0`); the library built with ng-packagr 22 still
  compiles and runs on Angular 21 and 22 consumers (`validate:consumer*`). The API snapshot was regenerated
  because ng-packagr 22 emits a more verbose `.d.ts`: the 73 exports and the source-level API surface
  (`api-surface.mjs`) are identical to 1.2.0. `zone.js` is a dev dependency only because Angular 22's
  unit-test builder probes for it.
- `validate:consumer` survives npm's `edgesOut` arborist crash on the Angular 21.2 toolchain by
  retrying with `--legacy-peer-deps` and verifying the library's peer ranges explicitly.
- Site: accessible filled-button token, `dark:` utilities follow `data-theme`, higher-contrast muted/
  subtle text, font preload + swap, `robots.txt`, removed an unused 460 KB editor bundle, smooth scrolling
  only on its demo page (the idle rAF loop it kept running on every page is gone).
- Docs/status text synchronised with source: CONTEXT, ROADMAP, stability table (aggregates, `MoveTime`,
  experimental aggregate).

### Commits in this release

#### Features

- **movement:** layout motion and shared-element reliability (1.6) ([0196851](https://github.com/Andersseen/angular-movement/commit/0196851a8897f3c05473c0e210b73164517bbfe6))
- **movement:** make moveLayout reliable under interruption, scroll, nesting and shared handover ([3253c5a](https://github.com/Andersseen/angular-movement/commit/3253c5a04135f52baddb73b2ba43f522ec7a6611))

#### Bug Fixes

- **movement:** keep the layout geometry types out of the global Window intersection ([63e7fb4](https://github.com/Andersseen/angular-movement/commit/63e7fb4e1f0d68d2728af3a04a5804fbfcffc1f1))
- **movement:** stop repeated moveDrag drift and add the 1.5 contract gate ([ed9bacb](https://github.com/Andersseen/angular-movement/commit/ed9bacbd7c3acde5961d8a2c1744ba52f9c2b17d))
- **movement:** stop repeated moveDrag drift and add the 1.5 contract gate ([6223381](https://github.com/Andersseen/angular-movement/commit/62233815cea8f44cf5877880bf7e77f8ed7d0ff6))

## [1.2.0] - 2026-09-26

**1.2 — Consumer DX & Imperative Motion.** Driven by an audit of the real apps that consume the
library (spec 014): the everyday path — hover, tap, in-view, stagger, enter, `provideMovement` —
gets clearer timing, correct touch semantics and shared interaction presets; `MoveAnimator`
becomes a complete imperative API. No stable API is broken; see `MIGRATION.md` for the few
type-level and behavioral notes.

### Added

- **`MoveTime`** — one timing vocabulary for every duration, delay and stagger: a number is
  milliseconds (unchanged, forever), a string states its unit (`"80ms"`, `"0.08s"`). Accepted by
  every directive timing input (`moveDuration`, `moveDelay`, `moveReverseDuration`, `moveStagger`,
  `moveStaggerStep`, `moveTextStagger`, `moveLoopDelay`), `provideMovement()` (`duration`,
  `delay`), `MoveAnimateOptions` (`duration`, `delay`), `MovePropertyTransition`,
  `MoveRepeatOptions.repeatDelay`, `MoveVariant` (`duration`, `delay`, `staggerChildren`,
  `delayChildren`) and `MoveAnimationConfig`. The injected `MovementConfig` stays numeric
  milliseconds. New helper `moveTimeToMs()`.
- Dev-mode warning for a numeric timing value between 0 and 1 (`[moveStaggerStep]="0.08"` —
  "Numeric timing values are milliseconds. Did you mean "80ms" or "0.08s"?"), once per input and
  value. Zero, whole milliseconds and explicit unit strings never warn.
- **`lift` and `press` presets** for `moveWhileHover` / `moveWhileTap` (`lift`: 4px rise on
  `translate`; `press`: 3% scale-down on `scale`). They write different style channels, so
  `moveWhileHover="lift" moveWhileTap="press"` composes exactly on one element.
- **`MoveAnimator`**: `animate()` accepts an `ElementRef` as well as an `Element` (new
  `MoveAnimationTarget` type); new `set(target, state)` commits a state instantly through the same
  composition the directives use; new `clear(target, properties?)` removes library-written inline
  styles. Both cancel the target's in-flight engine animation first and are SSR no-ops.
- **Pseudo-element / View Transition support**: `MoveAnimateOptions.pseudoElement` animates e.g.
  `::view-transition-new(root)` through the normal timing and reduced-motion resolution. Nothing is
  committed on finish (a pseudo-element has no inline style), it is skipped under reduced motion or
  `disabled`, never registered as the host's active player, and a no-op (never a throw, never a
  fallback onto the host element) where pseudo-element animation or the selector is unsupported.
- Documented and tested contract: `AnimationControls.finished` always resolves and never rejects.
- Docs: "Common patterns" (product card, button/link, staggered grid, imperative, View
  Transition), timing units, the three reduced-motion layers, awaiting and cancellation,
  arbitrary CSS properties, and when CSS is the better tool (pre-hydration first paint) — in both
  READMEs and on the site's patterns page. New `/demos/imperative` demo (MoveAnimator, View
  Transition reveal, trigger handle).
- E2E: `e2e/touch.spec.ts` (Chromium, Firefox, WebKit — tap on a `lift`+`press` link navigates,
  `touchstart` is never default-prevented, no sticky hover, touch-scroll from an animated link) and
  `e2e/consumer-dx.spec.ts` (lift+press composition, MoveAnimator set/clear/animate, View
  Transition reveal incl. reduced motion, two-phase trigger).

### Changed

- `moveWhileHover` now listens to Pointer Events and responds to mouse and pen only. Touch never
  triggers hover (touch feedback is `moveWhileTap`'s job), and the directive no longer calls
  `preventDefault()` — which used to suppress link/button activation on tap and could block
  scrolling, while compatibility mouse events after a tap left elements stuck "hovered". Mouse
  behavior is unchanged.
- An unparseable timing string (`moveDuration="fast"`) now warns and falls back to the default
  instead of producing `NaN`, which `element.animate()` rejects.
- `provideMovement()` treats an explicit `undefined` `duration`/`delay` as "not provided" instead
  of injecting `undefined`.
- The reduced-motion notice is logged once per session instead of on every animation resolution.
- `MovementConfig.disabled`, `provideMovement()` and `MoveAnimateOptions` JSDoc now explain the
  reduced-motion layering (OS preference automatic → `disabled` app kill switch → `moveDisabled`).

### Changed (experimental)

- `MoveTriggerDirective`: `moveTrigger` and `moveFrames` are optional. A bare `moveTrigger`
  attribute (or no value) is **imperative-only mode** — nothing plays until `play()` is called — so
  `<div #t="moveTrigger" moveTrigger>` replaces the `[moveTrigger]="false" [moveFrames]="{}"`
  workaround. Bound booleans behave exactly as before. Breaking only for a bare `moveTrigger`
  attribute used with `moveFrames`, which previously meant "always true" and played on init; bind
  `[moveTrigger]="true"` for that.
- `MoveTriggerDirective.play(frames?, options?)`: per-call `MoveAnimateOptions` (duration, delay,
  easing, spring, disabled, iterations, transition incl. repeat). Resolution order:
  `MOVEMENT_CONFIG` → directive inputs → `play()` options → reduced motion. `reset()` and destroy
  clean up the frames that were actually played.
- `SmoothScrollService` (fix): its native-scroll resync listened on `documentElement`, where page
  scroll events never fire, so in the default configuration keyboard scrolling, focus-into-view and
  programmatic `scrollIntoView()` were snapped back every frame — the spec 013 fix never ran for
  page scroll. It now listens on the Document for page scroll, and the RAF loop only writes
  `scrollTop` while its own lerp is moving (an idle write cancelled WebKit's animated keyboard
  scroll).

### Deprecated

- `MoveHoverDirective.onTouchStart()` / `onTouchEnd()` — no longer bound to any event; kept so the
  class shape stays compatible in 1.x.

### Fixed

- `AnimationControls.finished` could hang forever when the underlying WAAPI animation was cancelled
  by something other than the player (a skipped View Transition removing its pseudo-elements,
  `el.getAnimations().forEach((a) => a.cancel())`). It now resolves.

### `angular-movement-mcp` 0.2.0

- New `get_guidelines` tool: timing units, `lift`/`press`, touch vs hover, automatic reduced
  motion, `MoveAnimator` for imperative code, cancellation, View Transitions, narrow imports, CSS
  for first paint.
- `get_example` returns the narrow `importStatement` / `imports` and usage notes, writes presets
  and times as static attributes (`moveWhileHover="lift"`, `moveStagger="100ms"`), and uses the
  interaction presets for hover/tap.
- Fixed: regenerating the API snapshot produced **zero directives** since 1.1.0 —
  `.claude/scripts/api-surface.mjs` could not read `MOVEMENT_DIRECTIVES` once it became a spread of
  two aggregates. The extractor now follows spreads (and detects non-generic `signal()` members);
  a new test pins the committed snapshot. The `movement-usage` skill covers the same conventions.

## [1.1.0] - 2026-08-28

### Added

- Post-1.0 hardening pass (spec 013): `MOVEMENT_STABLE_DIRECTIVES` and
  `MOVEMENT_EXPERIMENTAL_DIRECTIVES` — new aggregates additively splitting `MOVEMENT_DIRECTIVES`
  (unchanged contents) by stability, for consumers who want a stability-pure `imports` spread.
- A small cross-browser e2e smoke suite (`e2e/cross-browser.spec.ts`) now runs on Chromium,
  Firefox, and WebKit in CI, alongside the existing Chromium-only comprehensive suite. New
  `e2e/composition.spec.ts` adds adversarial composition scenarios (drag+hover/tap, presence-for
  rapid mutations, presence destroy-mid-transition, scroll→transform→spring chains, rapid SVG
  icon/variant toggling).
- `docs/ai/ARCHITECTURE.md`: new sections documenting the transform ownership/composition model,
  the Motion Values runtime model, the `moveTransform()` interpolation contract, the smooth-scroll
  architectural status, the `MOVEMENT_DIRECTIVES` aggregate policy, and the browser
  support/testing strategy — see `docs/ai/specs/013-post-1.0-hardening.md` for the full audit.

### Changed (experimental)

- `SmoothScrollService`: fixed a real accessibility bug where native keyboard scrolling (arrows,
  Page Up/Down, Home/End, Tab-triggered focus-into-view) was fought and effectively broken while
  `[moveSmoothScroll]` was active — the RAF lerp loop now resyncs when it detects a `scrollTop`
  change it did not itself write, instead of snapping back toward a stale target. Internal only,
  no signature change.

### Fixed

- `MoveDragDirective` now cancels any in-flight engine-driven animation (`moveWhileHover`,
  `moveVariants`, `moveLayout`, ...) on the same element at `pointerdown`, instead of racing it — a
  genuine bug where a hover/variant/layout animation still mid-flight when a drag started could
  later overwrite the drag's movement when it committed its own final transform. Drag now owns the
  transform exclusively from `pointerdown` forward (see "Transform ownership and composition" in
  `ARCHITECTURE.md`).
- `MoveHoverDirective` / `MoveTapDirective` / `MoveFocusDirective` now cancel their own player once
  a `*movePresence` exit begins on their element, instead of potentially racing the real leave
  animation. Internal only, no signature change.
- `moveTransform()` now emits a dev-mode warning (once per distinct mismatched pair) when it falls
  back to a discrete midpoint switch for mismatched units, non-numeric strings, or embedded
  transform functions, instead of silently snapping with no indication why. Behavior for every
  previously-working case (matching numeric units) is unchanged.

### Investigated, no change made

- Secondary `angular-movement/experimental` entry point: re-audited, decision from spec 009
  reaffirmed — still no dependency stable consumers would need isolating from.
- Motion Values (`moveSpringValue`'s one-RAF-loop-per-call architecture): benchmarked at
  1/10/50/100 concurrent springs — linear registration growth, no leaks, no duplicate work found.
  No shared/batched scheduler introduced.

- New, independently-published package **`angular-movement-mcp`** (`projects/movement-mcp/`): a
  real MCP server (`list_directives`, `get_directive`, `list_presets`, `get_example`) plus an
  installable Claude Code skill (`movement-usage`), so an agent working in a consumer app can look
  up the library's real directive/preset API instead of guessing it. Installed via
  `npx angular-movement-mcp init`. Fully standalone — its own `package.json`, dependencies
  (`@modelcontextprotocol/sdk`, `zod`) and lockfile; `angular-movement` itself has zero new
  dependencies and zero code changes. Published independently via
  `.github/workflows/release-mcp.yml` (triggers on `mcp-v*.*.*` tags, reusing the existing
  `NPM_TOKEN` secret). See `docs/ai/specs/012-mcp-server-and-skill.md`.

## [1.0.0] - 2026-08-27

The 1.0 API freeze decision pass — see `docs/ai/specs/009-10-api-freeze-decision.md`. Decisions
only, no feature work: every 0.9 "stable candidate" reviewed and promoted, the experimental
compatibility policy for `1.x` made explicit, and a CI guard added against accidental public-API
drift.

### Changed

- **Every 0.9 "stable candidate" API promoted to stable**: `[moveAnimation]`, `*movePresenceFor`,
  `moveVariants`, `moveText`, `moveLoop`, `MoveAnimator`, `moveValue`, `moveTransform`,
  `moveSpringValue`. Also promoted, found via the same source audit (not in the original
  candidate list): the icon-helper presets `movePathDraw`, `moveIconPulse`, `moveIconBounce`,
  `moveIconShake`, `moveIconRotate`, and every supporting type in `presets.types.ts` that
  exclusively backs one of the above. None were renamed or redesigned — each held up against
  naming, lifecycle, reduced-motion, SSR, and test-confidence review as-is.
- `MoveVariantsDirective` now carries a `@stability` JSDoc tag (missing since it was introduced —
  a gap in the 0.9 audit, unrelated to the promotion decision).
- `MoveVariantsDirective.moveActiveVariant` is now `@deprecated` in favor of `moveVariant` — it
  remains a permanent, fully-supported alias for the same input; runtime behavior is unchanged.
- **Experimental compatibility policy decided for `1.x`**: no secondary
  `angular-movement/experimental` entry point (Option A). Experimental exports may change or be
  removed in any `1.x` minor, including breaking changes — documented in both READMEs and
  `docs/ai/ARCHITECTURE.md`. Every future experimental-only breaking change gets its own
  `### Changed (experimental)` heading in this file, distinct from normal `### Changed`.
- `ROADMAP.md`'s 1.0 section reflects the API-freeze and experimental-entry-point decisions as
  made, not open questions.

### Added

- **CI guard against accidental public-API drift**: `pnpm run api:check` diffs the library's
  freshly built type rollup (`dist/movement/types/angular-movement.d.ts`, generated by
  ng-packagr) against a committed snapshot (`projects/movement/api-report.txt`), wired into
  both `ci.yml` and `release.yml` right after the library build — a tag can point at a commit that
  never went through PR CI, so the freeze is verified again before an irreversible publish.
  `pnpm run api:snapshot` regenerates the snapshot for an intentional change, so the diff shows up
  for review in the PR. Manually verified to actually fail on a deliberate local change before
  being trusted as a real gate.
- **Consumer fixture extended to cover every newly-stable API.** `validation/consumer` is the only
  thing that type-checks the _shipped_ `.d.ts`, and it did not exercise several APIs this pass
  freezes: `moveTransform`'s string/unit overload (it must resolve to `Signal<string>`, which pins
  the overload order), the five icon helpers, `MOVE_PRESETS` indexing, `MoveTransitionConfig` with
  per-property timing, the `moveLoopType`/`moveLoopCount`/`moveLoopDelay` repeat inputs,
  `moveSpringValue`'s auto-inferred injector path, and `MoveAnimateOptions` /
  `MovePresenceForMode` / `MoveSpringValueConfig` as _nameable_ types rather than inferred
  literals. All now compile under AOT + `strictTemplates` on every supported Angular major.
- New tests for adversarial state-transition cases identified during the freeze review, added
  where a real coverage gap existed (none surfaced an actual bug): a destroyed `moveSpringValue`
  owner stops its RAF loop; a nested `[moveVariants]` child with no active-variant input of its
  own follows its parent; rapid `A → B → C` variant switching only lets `C` reach the engine; a
  nested `*movePresenceFor` tears down cleanly when its outer item leaves; repeated `moveLoop`
  preset switches cancel every prior player; `MoveAnimationDirective.cancelLeave()` (the hook
  `*movePresenceFor` uses on revive) stops an in-flight leave and still allows a fresh enter
  afterward. Also added a first spec file for `presets/icon-helpers.ts` (previously untested)
  covering its now-stable contract.
- `docs/ai/specs/009-10-api-freeze-decision.md` — the full audit and decision record.

## [0.9.0] - 2026-08-26

0.9 is an API-convergence / pre-1.0 hardening pass (spec 008) — auditing and fixing what 0.8
shipped rather than adding new features. See `docs/ai/specs/008-09-api-convergence-hardening.md`.

### Changed

- **`moveSpringValue`'s `injector` is now optional.** Called from a field initializer, constructor,
  or `runInInjectionContext`, it infers the injector automatically via `inject(Injector)` — the
  same convention `toSignal`/`toObservable` use. Passing `{ injector }` explicitly still works
  identically for calls outside an injection context.
- **`moveSpringValue` now respects `prefers-reduced-motion`** — previously the only motion
  primitive in the library that didn't check it automatically; a consumer had to resolve and pass
  `disabled` manually. It now jumps straight to the target value under reduced motion, same as
  `config.disabled`.
- `moveScroll` and `moveParallax` promoted from stable candidate to stable — both have zero open
  gotchas and strong test coverage since their 0.7.0 reduced-motion fix.
- Root README, package README, and `docs/ai/ARCHITECTURE.md` quick-start examples now recommend
  importing individual directives instead of spreading `MOVEMENT_DIRECTIVES`, which stays
  documented as a convenience option.
- Documented the intended hierarchy between primitives that look interchangeable but solve
  different problems: `[move]`/`moveAnimate` vs `[moveAnimation]`, `moveVariants` vs
  `moveTarget`/`moveTrigger`, and `moveStagger` vs a variant's `staggerChildren`.
- Every previously-unclassified public export (mostly `presets.types.ts`, icon helpers, motion
  value config types, drag/presence-for/stagger types) now carries a `@stability` JSDoc tag.

### Fixed

- **`MoveLayoutDirective`, `MoveTextDirective`, `MoveInViewDirective` now honour
  `MOVEMENT_CONFIG.disabled`.** All three resolved a `disabled` config correctly but then
  hardcoded `disabled: false` at the `AnimationEngine.play()` call, silently ignoring the app-wide
  kill switch from `provideMovement({ disabled: true })` — the same bug class that broke
  `moveScroll`/`moveParallax` reduced-motion handling in 0.7.0. `MoveInViewDirective` also now
  re-checks `prefers-reduced-motion` at play time (not just at `ngOnInit`), so a preference toggled
  between mount and the element intersecting is still honored.
- **`MoveTextDirective` could orphan an `IntersectionObserver` on destroy.** Its effect defers work
  via a microtask; destroying the directive in the same tick the effect fired let that microtask
  run after `ngOnDestroy` and create an observer nothing would ever disconnect. Guarded with a
  destroyed flag.
- **`SmoothScrollService` (root singleton) now warns in dev mode** when a second
  `[moveSmoothScroll]` element (or a manual `.init()` call) tries to activate while it is already
  driving a different element, instead of silently doing nothing. A directive's `ngOnDestroy` no
  longer tears down the service if it isn't the element the service is actually driving, so a
  misused second instance can't kill scrolling for the one that legitimately owns it. New
  `activeElement` getter exposes ownership.

### Removed

- **`MOVE_VARIANTS_PARENT` and `MoveVariantsProvider` are no longer exported.** They lived directly
  in the barrel-exported `move-variants.directive.ts`, unlike the identical
  `MOVE_STAGGER_PARENT`/`MOVE_PRESENCE_PARENT` pattern, which deliberately lives in un-exported
  `tokens/*.ts` files and was never documented as public. Moved to internal
  `tokens/variants.tokens.ts`. **Breaking, but nothing outside the library referenced either
  symbol** (verified across the demo site and both READMEs) — see MIGRATION.md.
- **`CompositeAnimationControls` (the concrete class) is no longer exported.** Every return path
  already types itself as the still-public `AnimationControls` interface; the class was an
  engine-internal detail parallel to `AnimationEngine`, which already stayed internal so 1.0 can
  freeze the barrel without freezing the engine. **Breaking, narrow** — see MIGRATION.md.

## [0.8.0] - 2026-08-17

### Added

- **Repeat controls: `repeatType`, `repeatDelay`, repeat count.** `WaapiPlayer` never set
  `direction`, so every loop restarted hard at frame 0 — `moveLoop` could spin but never breathe,
  pulse or yoyo, which is most of what looping is for. `repeatType: 'reverse'` now alternates
  direction, and `repeatDelay` pauses between cycles by baking a hold into the timeline (WAAPI has
  no per-iteration delay). Available as `moveLoopType` / `moveLoopDelay` / `moveLoopCount`, and as
  `repeat` / `repeatType` / `repeatDelay` on `MoveTransitionConfig` for variants, targets and
  triggers.
- **`[moveWhileDrag]`.** Hover, tap and focus each had a `while*` state; drag did not, so the
  near-universal "lift the card while dragging" could not be expressed. The gesture is composed into
  the drag's own transform write rather than handed to the engine, because the engine would become a
  second writer of `transform` and clobber the drag translate on every pointermove. On release it
  goes back through the engine in the same play as the snap-back, so scale and translate settle
  together.
- **`mode: 'popLayout'` for `*movePresenceFor`.** An exiting row held its space for the whole leave;
  it is now lifted out of flow so the remaining rows close the gap immediately.
- **Variant orchestration: `staggerChildren`, `delayChildren`, `when`.** Nested `[moveVariants]`
  children are staggered in document order on a variant change, which previously required the
  separate `moveStagger` directive that does not compose with variant switching.
  `when: 'beforeChildren' | 'afterChildren'` orders the parent against its children.
- **`transition.times`.** Keyframe arrays were always evenly spaced, so `{ x: [0, 100, 0] }` could
  never dwell. Offsets that cannot describe a timeline warn and fall back to even spacing.
- **`*movePresenceFor` — exit animations for keyed lists.** `@for` destroys an embedded view the
  moment its item leaves the source array, so animating list removals was impossible, and
  `*movePresence` only ever covered a single boolean-guarded template. Toast stacks, filtered grids
  and todo rows — the most common motion pattern there is — had no workaround at all. The new
  structural directive renders the list itself and keeps a removed item mounted until that item's
  leave animations resolve. Each row gets its own presence scope, so removing one row never animates
  its siblings, and every existing presence child (`[move]`, `[moveAnimation]`, `moveLeave`,
  `moveVariants`) works inside it unchanged. `mode: 'sync'` (default) overlaps enters and leaves;
  `mode: 'wait'` holds new rows until pending leaves finish.
- **`MoveAnimator` — a supported imperative API.** Nothing outside a directive could animate: the
  barrel exported `AnimationControls` but not the engine, and the package `exports` map blocks deep
  imports. `MoveAnimator.animate(el, keyframes, options)` resolves partial options against
  `MOVEMENT_CONFIG` and the reduced-motion preference in exactly the order the directives use, so
  imperative calls cannot quietly get different semantics. `AnimationEngine` stays internal on
  purpose — 1.0 freezes the barrel, and keeping the engine out of that contract is what leaves it
  free to change afterwards.
- **Angular 22 support.** The peer range widens from `^21.2.0` to `^21.2.0 || ^22.0.0`. Angular 22
  has been stable and npm `latest` for a while, so `npm install angular-movement` in a new project
  failed outright with an `ERESOLVE` peer conflict — the library was effectively uninstallable for
  anyone starting today.
- **Real-app validation** (`pnpm validate:consumer`, ROADMAP 0.7's headline item). Packs the library
  and compiles the tarball inside a throwaway Angular app per supported major, with a plain
  `npm install` so peer conflicts surface the way a user sees them. Until now nothing compiled the
  published package: the demo site imports it through a Vite source alias, so packaging breakage was
  structurally invisible. This is what found the Angular 22 defect above, on its first run. It runs
  in CI and as the last gate before publish.
- `/docs/patterns` — the Angular features people trip over: `@if` destroying a view before a leave
  animation can play, `@for` + `moveStagger` and why `track` matters, SSR, standalone imports, and
  reduced motion.
- `MIGRATION.md` — upgrade notes for 0.5→0.6 and 0.7→0.8, each marked breaking or advisory.

### Changed

- **Per-property easing is implemented instead of warned about.** `transition-composer` used to warn
  that it was "not supported yet" and fall back to the global easing, so specifying one easing for
  `opacity` and another for `x` silently got neither. A WAAPI keyframe's easing applies to every
  property in that segment, so differing easings now run as separate animations behind
  `CompositeAnimationControls` — one handle, so `cancel()` still stops all of them. Transform
  channels remain a single group by design, since they compose into one `transform` string and two
  animations writing it would clobber each other; that is now the only case the warning covers.
- **`[moveAnimation]` now reacts to `animate` state changes.** `animate` is a state, so changing it
  should animate to it — the contract this directive copies from Framer Motion. It was init-only,
  ignoring every later change. It now animates from the state it last settled on, falling back to
  `initial` on the first render. The state is compared **by value**, because a template binding an
  object literal hands the input a new reference on every change detection pass and a reference
  comparison would replay the animation continuously.
- **The input-reactivity contract is now correct and frozen for 1.0.** The documented table was
  wrong: `moveLoop` and `moveText` were listed as init-only while both have had a constructor
  `effect()` reading every input. The remaining one-shot directives (`[move]` / `moveAnimate`,
  `moveEnter`, `moveLeave`, `moveInView`, `moveSmoothScroll`) are documented as one-shot **by
  design** rather than as an unresolved roadmap item.
- Dropped the unused `zone.js` runtime dependency from the demo app. The app has been zoneless
  since it adopted `provideZonelessChangeDetection()`, nothing imported zone.js, and it was
  never in the client bundle — Angular declares it as an _optional_ peer, so it was pure
  install weight. Library unit tests, build, e2e and the consumer validation all pass without it.
- GitHub Actions bumped to `checkout@v5` / `setup-node@v5`, clearing the Node 20 deprecation warning.
- README, package README and the docs site state both supported Angular majors.

### Fixed

- **`moveLayoutId` did nothing.** It was declared, listed in the docs site's directive reference and
  exercised in the consumer validation app, yet no code ever read it — setting it was a silent
  no-op. Shared layout transitions are now implemented: a registry tracks the last known rect per
  id, and an element mounting with an id another element already holds animates in from that
  element's rect, giving the magic-move between two distinct DOM nodes. Entries outlive their
  element (a handover destroys the outgoing node and creates the incoming one in the same pass, in
  no guaranteed order) and age out after 300ms, which bounds how long a removed position stays
  claimable.
- **Reduced motion never reached the end state for SVG path properties on a transformed host.** The
  disabled/reduced-motion path had an `if`/`else` whose two branches were identical, and both
  applied styles with `style.setProperty(camelCaseName, …)` — a silent no-op, verified: it leaves
  the property empty where a direct assignment lands the value. An `icon-draw` preset on an element
  that already had a transform therefore stayed at its initial dash offset. Both branches now go
  through the same helper the non-composed path already used.
- **`moveScrollContainer` and `moveParallaxContainer` did nothing while smooth scroll was active.**
  Both directives skipped attaching their native scroll listener whenever `SmoothScrollService` was
  running, but that service only drives the root/page scroll — a custom container keeps scrolling
  natively, so it was left with no scroll source at all and the animation froze. `moveParallax` also
  preferred the service's page offset over the container's own `scrollTop`, feeding a page-relative
  number into a container-relative calculation. Any app calling `SmoothScrollService.init()` — the
  documentation site included — had a completely inert `moveScrollContainer`, an input added in
  0.6.0 precisely for this case. Both now defer to the service only when they actually track the
  page.

## [0.7.0] - 2026-08-07

### Fixed

- **`moveScroll` and `moveParallax` ignored `prefers-reduced-motion`.** Both hardcoded
  `disabled: false` in the config handed to the engine and never consulted the user's preference, so
  scroll-linked and parallax motion — precisely the kind WCAG 2.3.3 asks to suppress, and the kind
  most likely to affect users with vestibular disorders — kept running with "Reduce motion" enabled.
  Both now skip animating entirely, leaving the element in its natural CSS state so scroll-driven
  reveals stay readable rather than stuck at an invisible initial keyframe. Covered by unit tests
  and by browser-level e2e that emulates the media query.
- The demo site advertised **v0.5.0** in the navbar while npm was on 0.6.0. The version is now
  injected from `projects/movement/package.json` at build time, so it cannot go stale again.
- `moveLayout` no longer double-counts the host's own CSS transform. FLIP snapshots are now measured
  in untransformed layout space, so a committed `moveWhileHover` scale, a `moveDrag` offset, or the
  tail of a previous FLIP can no longer leak into the delta — a plain hover scale on a
  `[moveLayout]` element used to trigger a spurious layout animation. Closes the last open item of
  spec 001.
- Documentation drift found by the new `docs:check` gate: six directive inputs were documented as
  required when they are optional in the source (`moveEnter`, `moveLeave`, `moveInView`, `moveText`,
  `moveScroll`, `moveLoop`), `moveParallaxContainer` (shipped in 0.6.0) was never documented, and a
  `moveSmoothScroll` input was documented that has never existed.

### Added

- Test hardening for 1.0 (spec 003). The suite went from 241 to **372** unit tests and 25 to **39**
  e2e tests; statement coverage 86.66% → **93.49%**, branch 80.65% → **86.36%**. No library file is
  below 87.5% statements, and `base-player.ts` / `waapi-player.ts` are at 100%.
  - Three cross-cutting contract specs replace what would have been ~50 near-identical per-directive
    tests, asserting at the `Element.animate()` boundary rather than on internal config:
    `reduced-motion.spec.ts` (12 directives, each with a control case proving the assertion can
    fail), `teardown.spec.ts` (no animation survives destroy; re-triggering cancels the previous
    one), and `ssr.spec.ts` (18 directives render on the server without touching `Element.animate`,
    `IntersectionObserver` or `requestAnimationFrame`).
  - `base-player.ts` had no spec at all; it now has one covering the finish/commit/cancel sequence,
    `once` listener registration, missing `commitStyles`, and the idle-cancel branch.
  - `waapi-player.ts` covers the infinite-iteration path used by `moveLoop`, which must never fire
    `onDone`.
  - e2e interaction tests for drag, presence, variants, stagger, in-view and scroll — the coverage
    ROADMAP 0.7 asks for.
  - `moveStagger` gained integration coverage: its previous tests registered plain elements by hand,
    so a broken `MOVE_STAGGER_PARENT` wiring would not have been caught.
- `data-testid` anchors on the presence, variants, stagger, in-view and scroll demo pages so e2e has
  stable selectors.
- `@stability` JSDoc tag (`stable` / `candidate` / `experimental`) on every public declaration, so
  the guarantee is visible in the IDE instead of only in the README table. Experimental declarations
  also carry the standard `@experimental` tag.
- `pnpm docs:check` (`scripts/check-docs-drift.mjs`) — validates documented selectors, input names
  and required flags against the parsed library source, and checks that both docs pages only mention
  identifiers that still exist. Runs in CI.
- `src/app/shared/api/directive-reference.ts` — single definition of the structured directive
  reference, now consumed by the `/api/directives` route.
- Live demo pages for `moveSmoothScroll` / `SmoothScrollService` and for the signal helpers
  `moveValue` / `moveTransform` / `moveSpringValue`, both registered in the demos nav and covered by
  Playwright.
- Test coverage for the two weakest files: `MoveScrollDirective` (66.7% → 87.8% statements; custom
  container mode, malformed offsets, RAF lerp settle, teardown) and `SmoothScrollService`
  (66.7% → 96.5%; touch drag, momentum decay, nested scrollables, clamping).

### Changed

- `moveText` and `moveLoop` are now classified as stable candidates in the API-stability table; they
  were previously unlisted.

## [0.6.0] - 2026-08-04

### Added

- Open source community files: contributing guide, code of conduct, support policy, security
  policy, and roadmap.
- GitHub issue forms, pull request template, and Dependabot configuration.
- `engines/transform-state.ts` and `composeElementKeyframes()` for unified transform composition.
- `Release` GitHub Actions workflow that publishes the library to npm (with provenance) and creates
  a GitHub Release when a `v*.*.*` tag is pushed (requires the `NPM_TOKEN` secret).
- `pnpm release <patch|minor|major|X.Y.Z>` script that bumps the library version, rolls the
  `CHANGELOG.md` Unreleased section, commits, and tags (supports `--dry-run` and `--push`).
- Redesigned, more visual root README with a screenshot hero, badge row, feature grid, and
  collapsible recipes.
- Live demo pages for `[moveAnimation]` and `[moveWhileFocus]`.
- Playwright interaction tests for the new animation and focus demos.
- API stability and input-reactivity tables/sections in the README, package README, API Guide,
  Reference page, and `docs/ai/ARCHITECTURE.md`.
- `moveParallaxContainer` input on `MoveParallaxDirective` for custom scrollable containers.

### Changed

- CI now has explicit permissions, concurrency, manual dispatch, and shared Node version config.
- Cloudflare deploy now runs on `main` pushes and manual dispatch instead of all pull requests, so
  external contributions are not blocked by missing deployment secrets.
- README files now expose CI, npm, license, contribution, security, and roadmap entry points.
- `moveSpringValue` now requires `injector` in its config.
- `SmoothScrollService` skips initialization when `prefers-reduced-motion` is active.
- `moveText` is now reactive to input changes.
- Demo pages and the demo container now import only the specific directives they use instead of
  pulling in the full `MOVEMENT_DIRECTIVES` array, improving route-level tree-shaking.
- `MoveVariantsDirective`'s active-variant input renamed from `moveAnimate` to `moveVariant` (with
  `moveActiveVariant` as an alias), removing the selector collision with `MoveAnimateDirective`.
- Numeric and boolean directive inputs now coerce attribute values, so bare/string attributes like
  `moveDuration="400"` and `moveInViewOnce="false"` behave as expected.
- Root and package README examples now use the correct active-variant input (`moveVariant` /
  `moveActiveVariant`), focus selector (`moveWhileFocus`), and `moveSpringValue` config with
  `{ injector: inject(Injector) }`.
- `move-animation.utils.spec.ts` now covers `optionalNumberAttribute`, `numberAttribute`,
  `optionalBooleanAttribute`, and `booleanAttribute` coercion.
- `move-parallax.directive.spec.ts` now includes tests for `moveParallaxContainer` behavior.

### Fixed

- Transform composition between `moveLayout`, `moveDrag`, and keyframe animations now uses a single
  composed `transform` channel, avoiding fights over inline styles.
- `moveDrag` guards against detached elements during pointer events and release animations.
- `movePresence` no longer removes a recreated view if a stale leave promise resolves after a quick
  toggle back to visible.
- `MoveSmoothScrollDirective` no longer fails to compile — `moveSmoothScrollLerp` coerces to a
  required number instead of an incompatible `number | undefined`.
- `MoveAnimationDirective` test suite expanded to cover keyframe conversion, ignored properties,
  timing/spring/disabled inputs, reduced motion, exit/presence behavior, cancellation, and SSR
  safety.
- `optionalBooleanAttribute` now treats an empty string attribute as `true`, matching standard HTML
  boolean attribute behavior and the helper's documented contract.
- Parallax demo now uses `[moveParallax]` with `moveParallaxContainer` instead of `[moveScroll]`.

### Removed

- Unused constants from the internal `constants.ts` (kept only `DEFAULT_PERSPECTIVE` and the spring
  simulation constants that are actually referenced by the engines).

## [0.5.0] - 2026-06-15

### Added

- `moveStaggerStep` as an explicit stagger interval alias, while keeping `[moveStagger]="80"`.
- `moveDragSnapPoints` for snap-target drag interactions with axis-lock and constraint support.
- Signals-native motion helpers: `moveValue`, `moveTransform`, and `moveSpringValue`.
- `moveParallax` now exposes a `progress` signal, matching `moveScroll`.
- Docs pages for API Reference and Presets, plus e2e coverage for docs routes.
- Shared npm/pnpm/yarn install command selector across home and docs.
- Release checklist for test, build, e2e, package, and publish checks.

### Changed

- Documentation now positions the package as an Angular-native API powered by the Web Animations
  API.
- Demo pages for layout, loop, target, SVG icons, and leave now better match production usage.
- `moveLeave` examples now use `movePresence`, because direct `@if` / `*ngIf` removal happens
  before an attribute directive can animate.

### Fixed

- Child `[move]` animations no longer get disabled by an ancestor `moveVariants`; only a same-host
  `moveVariants` owns `moveAnimate`.
- `movePresence` now cancels in-flight leave players when removal is interrupted by a quick toggle
  back to visible.
- The packaged npm artifact now includes the MIT license file.
- Per-property transition composition now preserves string values such as `strokeDasharray`.
- Transform and SVG properties such as `x`, `y`, `scale`, `rotate`, `blur`, and `pathLength` use
  the same keyframe composition path as normal animations.
- Layout animation handles browser guards, zero-size rects, disabled refresh, and no-player cleanup.
- Removed unused `/api/generate` server endpoint.

## [0.4.0] - 2026-06-07

### Added

- **Motion-style bindings** — `MoveAnimateDirective` now supports `[moveInitial]`,
  `[moveAnimate]`, and `[moveExit]` state objects for a Framer Motion-like authoring flow.
- **Target presets** — `MoveTargetDirective` can now resolve named presets via `movePreset`,
  so boolean target animations work with either `[moveFrames]` or preset names.
- **Demo smoke coverage** — Playwright now validates every demo route so regressions in the docs
  app surface before publishing.

### Changed

- `moveAnimate` now accepts string variant names when used together with `moveVariants`, removing
  the need for `$any()` casts in Angular templates.
- Updated demos to use the new binding API and corrected install/import examples to the published
  `angular-movement` package name.

### Fixed

- Fixed SSR/template type issues in the drag, variants, and icon demos.
- Fixed icon target demos that used `movePreset` without custom `moveFrames`.

## [0.3.0] - 2026-05-23

### Added

- **Demo app: SVG Icons page** — New interactive demo at `/demos/icons` showcasing:
  - `moveTrigger` with `pathLength` / `pathOffset` drawing
  - `moveVariants` with per-property `transition` overrides
  - `movePathDraw()` helper function
  - `icon-bounce` preset on multi-part SVGs
- **Version bump** to `0.3.0` across library package and demo UI.

## [0.2.0] - 2026-05-23

### Added

- **SVG path drawing** — Official support for `pathLength`, `pathOffset`, and `pathSpacing` on SVG geometry elements (`<path>`, `<circle>`, `<line>`, `<polyline>`, etc.). These are automatically converted to `strokeDasharray` / `strokeDashoffset` under the hood.
- **Per-property transitions** — `MoveTransitionConfig` allows different `duration`, `delay`, and `easing` per animated property when using WAAPI. Useful for icon animations where opacity and path drawing should run on different timings.
- **`MoveTriggerDirective`** — New directive (`[moveTrigger]`, `exportAs: 'moveTrigger'`) for one-shot boolean triggers. Unlike `moveTarget`, `false` does not reverse the animation; it resets to `initial`, `final`, or `clear` state. Supports imperative `play()`, `reset()`, and `set(state)` methods.
- **Motion-style variants with transitions** — `MoveVariant` now accepts an optional `transition` field with per-property overrides. Works seamlessly in `MoveVariantsDirective`.
- **Icon helpers** — New preset functions for common icon micro-animations:
  - `movePathDraw(overrides?)`
  - `moveIconPulse(overrides?)`
  - `moveIconBounce(overrides?)`
  - `moveIconShake(overrides?)`
  - `moveIconRotate(overrides?)`
- **New string presets** — `icon-draw`, `icon-pulse`, `icon-bounce` added to `MOVE_PRESETS`.
- **`moveReverseDuration="0"` stable reset** — `MoveHoverDirective` and `MoveTapDirective` now clear inline styles immediately when reverse duration is `0`, preventing residual transforms on interrupted interactions.
- **Improved `MoveKeyframes` typing** — Added explicit SVG properties: `pathLength`, `pathOffset`, `pathSpacing`, `strokeDashoffset`, `strokeDasharray`, `fillOpacity`, `strokeOpacity`. `MoveValuePair` now accepts `string` values (e.g. for `strokeDasharray`).

### Changed

- `AnimationEngine.play()` now normalizes `pathLength` / `pathOffset` into `strokeDasharray` + `strokeDashoffset` before creating the player.
- `MoveTargetDirective` accepts an optional `[moveTransition]` input for per-property timing overrides.
- `MoveVariantsDirective` forwards variant-level `transition` config to the engine.
- `WaapiPlayer` constructor now accepts pre-computed `Keyframe[]` arrays (used by the transition composer).

### Fixed

- Residual inline styles on rapid hover/tap interruptions are now cleaned reliably via `clearComposedStyle(el, Object.keys(frames))`.
- `MoveTriggerDirective` ensures no broken transforms or stroke dash styles remain after cancellation when `moveResetState` is set to `'clear'`.

## [0.1.0] - 2026-05-22

### Added

- `MoveTargetDirective` - animate any element with a boolean trigger, including smooth reverse.
- `AnimationEngine` now auto-sets `strokeDasharray` when animating `strokeDashoffset` on SVGGeometryElements.
