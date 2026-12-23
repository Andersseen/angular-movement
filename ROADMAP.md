# Roadmap

The current repository baseline is **1.2.0**. The historical milestones below retain their original
planning/release wording. For the proposed **1.3 → 1.9 → conditional 2.0** runway, implementation-backed
audit, SDD, migration strategy and validation gates, see [the future roadmap](docs/v2/README.md).

This roadmap is intentionally focused on making angular-movement stable and useful in real Angular
projects. New features are welcome, but the main priority before `1.0` is predictability.

## 0.6 - API hardening — released 2026-08-07

- [x] Define which APIs are stable and which are experimental.
- [x] Tighten transform composition so layout, drag, and keyframe animations do not fight over
      inline styles.
- [x] Add more tests for interrupted animations, reduced motion, SSR guards, and nested directives.
- [ ] Clarify dynamic input behavior for directives that currently run once on init — documented in
      the README, but the reactive-vs-init-only decision is deferred to 1.0.

## 0.7 - Real app validation — complete

- [x] Add richer e2e coverage for drag, scroll, presence, and variants.
- [x] Test the library in at least two non-demo Angular apps. `pnpm validate:consumer` compiles the
      packed package inside a real Angular app per supported major, in CI and before every publish.
      It immediately found the library uninstallable on Angular 22.
- [x] Improve docs around common Angular patterns such as `@if`, `@for`, SSR, and standalone imports
      (`/docs/patterns`).
- [x] Add migration notes for any renamed or deprecated APIs (`MIGRATION.md`).

## 0.8 - Presence lists and API freeze prep — released 2026-08-17

- [x] `*movePresenceFor` — keyed-list presence: a removed item stays mounted until its own leave
      animations resolve, with per-item presence scope and `mode: 'sync' | 'wait'`.
- [x] `MoveAnimator` — the only exported imperative entry point; `AnimationEngine` stays internal
      so 1.0 can freeze the barrel without freezing the engine.
- [x] Shared layout (`moveLayoutId`) — a mounting element animates in from the rect of the element
      it replaces.
- [x] `[moveAnimation]` becomes reactive to its `animate` state (compared by value, deliberately).
- [x] Repeat controls (`repeatType: 'reverse'`, `repeatDelay`, cycle counts), `moveWhileDrag`,
      `mode: 'popLayout'`, variant orchestration (`staggerChildren`/`delayChildren`/`when`),
      `transition.times` and real per-property easing.
- [x] Angular 22 peer support (`^21.2.0 || ^22.0.0`), found and fixed by `validate:consumer`.

## 0.9 - API convergence / pre-1.0 hardening — this milestone

0.8 made the library feature-complete for the shape 1.0 wants to freeze. 0.9 is not another
feature milestone — it audits everything shipped so far and fixes what a 1.0 freeze can't carry
forward: accidental public exports, inconsistent reduced-motion handling, one real teardown bug,
and docs that had drifted from what actually shipped. See
`docs/ai/specs/008-09-api-convergence-hardening.md` for the full audit and change list.

- [x] Public API audit: two accidental barrel leaks removed (`MOVE_VARIANTS_PARENT` /
      `MoveVariantsProvider`, `CompositeAnimationControls`) — both internal implementation details
      with the same status as `AnimationEngine`, which already stayed internal.
      **Breaking, narrow, zero known external usage.**
- [x] Every previously-unclassified public export now carries a `@stability` JSDoc tag.
      `moveScroll` and `moveParallax` promoted candidate → stable (strong coverage, no open
      gotchas since their 0.7 reduced-motion fix).
- [x] `moveSpringValue`'s `injector` becomes optional — inferred automatically from the calling
      injection context, the same convention `toSignal`/`toObservable` use. It also now respects
      `prefers-reduced-motion` on its own, closing a gap where every directive did but this
      signal-first helper didn't.
- [x] Fixed three directives (`moveLayout`, `moveText`, `moveInView`) that resolved
      `config.disabled` correctly but then hardcoded `disabled: false` at the engine call site,
      silently defeating the app-wide `MOVEMENT_CONFIG.disabled` kill switch — the same bug class
      that broke `moveScroll`/`moveParallax` reduced-motion in 0.7.
- [x] Fixed a real teardown gap: `MoveTextDirective` could create an orphaned
      `IntersectionObserver` if destroyed in the same tick its effect fired.
- [x] `SmoothScrollService` (root singleton) now warns in dev mode on second-instance misuse
      instead of silently going inert, and a losing directive's `ngOnDestroy` no longer tears down
      an instance it doesn't own.
- [x] Documented the intended hierarchy between overlapping-looking primitives
      (`[move]`/`moveAnimate` vs `[moveAnimation]`; `moveVariants` vs `moveTarget`/`moveTrigger`;
      `moveStagger` vs a variant's `staggerChildren`) instead of redesigning any of them.
- [x] Quick-start docs recommend importing individual directives; `MOVEMENT_DIRECTIVES` stays
      documented as a convenience option.

## 1.0 - Stable release

`0.9 → stabilization / real-world bug fixing → 1.0` is the intended path — no large feature
milestone sits between them. Spec 009 made the API-freeze decisions below; see
`docs/ai/specs/009-10-api-freeze-decision.md` for the full audit.

- [x] Freeze the public API surface. Every 0.9 "stable candidate" (`[moveAnimation]`,
      `*movePresenceFor`, `moveVariants`, `moveText`, `moveLoop`, `MoveAnimator`, `moveValue`,
      `moveTransform`, `moveSpringValue`, plus the icon-helper presets found in the same audit)
      promoted to stable — reviewed against naming, lifecycle, reduced motion, SSR, and test
      confidence, with no redesign needed. `moveLayout`, `moveDrag`, `moveSmoothScroll`,
      `moveTarget`, `moveTrigger` stay experimental (real API-shape or maturity constraints, not
      missing polish).
- [x] CI-enforced guard against accidental public-API drift: `pnpm run api:check` diffs the
      library's built type rollup against a committed snapshot (`projects/movement/api-report.txt`),
      wired into `ci.yml`.
- Publish stable docs for each directive.
- Confirm Angular peer dependency policy. **Decided:** support the current and previous majors
  (`^21.2.0 || ^22.0.0` today), each verified by `validate:consumer` in CI.
- Keep package output minimal and verified with `pack:check`.
- Provide clear upgrade notes from the latest `0.x` release.
- [x] Secondary `angular-movement/experimental` entry point: **decided against for 1.0** (Option A —
      keep experimental exports in the main entry point, with an explicit `1.x`-minor-may-break
      versioning policy documented in both READMEs and `ARCHITECTURE.md`). Moving today's
      experimental surface would be migration churn with no architectural win; revisit only if a
      concrete reason appears in a future minor. **Reaffirmed in spec 013** after a fresh audit —
      still no such reason.

## 1.x - Post-1.0 hardening (spec 013)

Not a feature milestone — a hardening pass over ten architectural/product-quality risk areas
identified after the freeze. See `docs/ai/specs/013-post-1.0-hardening.md` for the full
investigation, decisions, and verification.

- [x] Cross-browser e2e: a small smoke suite (`e2e/cross-browser.spec.ts`) now runs on Chromium,
      Firefox, and WebKit; the comprehensive suite stays Chromium-only.
- [x] `MOVEMENT_DIRECTIVES` stability split: additive `MOVEMENT_STABLE_DIRECTIVES` /
      `MOVEMENT_EXPERIMENTAL_DIRECTIVES` aggregates, contents unchanged.
- [x] Motion Values (`moveSpringValue`) profiled at 1/10/50/100 concurrent springs — architecture
      found acceptable, no shared scheduler added.
- [x] `moveTransform()` interpolation made explicit and extensible; mismatched units/colors/
      transform-functions now warn instead of silently snapping.
- [x] Real bug fixed: `MoveDragDirective` now preempts an in-flight engine-driven animation on
      `pointerdown` instead of racing it (a genuine transform-ownership race, not previously known).
- [x] Real bug fixed: `SmoothScrollService` no longer fights native keyboard scrolling.
- [x] Composition/adversarial e2e coverage added (`e2e/composition.spec.ts`).
- [x] Package description/keywords repositioned to reflect the library's actual current scope.

## 1.2 - Consumer DX & Imperative Motion (spec 014) — released 2026-09-26 as 1.2.0

Driven by an audit of the real apps consuming the library, not by feature count. See
`docs/ai/specs/014-consumer-dx-imperative-motion.md`.

- [x] `moveWhileHover` uses Pointer Events: mouse and pen hover, touch never does, no
      `preventDefault()` (links and scrolling stay native on touch).
- [x] `MoveTime`: one timing vocabulary (`80`, `"80ms"`, `"0.08s"`) across directives, options and
      `provideMovement()`; dev warning for fractional-millisecond values.
- [x] `lift` / `press` interaction presets that compose on one element.
- [x] `MoveAnimator`: `ElementRef` targets, `set()` / `clear()`, pseudo-element / View Transition
      support.
- [x] `MoveTrigger` (experimental): imperative-only mode, per-call `play()` options.
- [x] `finished` never hangs or rejects; contract documented.
- [x] Docs: common patterns, timing, reduced-motion layers, cancellation, arbitrary CSS, when CSS is
      better. Site onboarding no longer teaches `MOVEMENT_DIRECTIVES`.
- [x] MCP 0.2.0: `get_guidelines`, narrow imports in `get_example`, snapshot extractor fixed.
- [x] Cut the release (`pnpm release minor --push`) and `mcp-v0.2.0`.

## Later ideas

- Visual regression tests for selected demos.
- More preset packs for product UI, icons, and route transitions.
- A `sequence()` primitive on `MoveAnimator`, if a consumer needs whole-chain cancellation (see
  spec 014 §10).
- An SSR-rendered initial-state mechanism for above-the-fold entrances (today: CSS).
- Additional examples for dashboards, SaaS apps, marketing pages, and mobile UI.

## 1.3 - Adoption, DX & Website (spec 016) — in development

See [spec 016](docs/ai/specs/016-1.3-adoption-dx-site.md). Documentation correctness, a safe code
block, docs navigation, a new homepage, "choose the right tool" and migration guidance, a read-only
migration assessment package, packed-package browser/SSR/hydration validation and runtime regression
tests. No new runtime API.

## Production hardening (spec 029) — in review

An independent audit of 1.7.0, re-run against 1.8.0. See
[spec 029](docs/ai/specs/029-production-hardening.md) and its
[evidence](docs/v2/evidence/1.10/README.md). No new runtime API.

- [x] Eleven audit findings closed, each with a regression test.
- [x] Unused directives leave the application bundle; sizes measured and budgeted in CI.
- [x] README examples, bare attributes and a routed SSR page checked against the packed library.
- [ ] Screen-reader and physical-device passes (need people and hardware).
