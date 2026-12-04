# 1.8 evidence — scoped motion orchestration (spec 025, target library 1.7.0)

Evidence directories count milestones, not releases. Baseline `main` @
`3baf7ec34b7b86cfb093228a13bfff731214ac52`, source 1.6.1, npm `latest` 1.2.0, MCP source 0.2.0 /
npm 0.1.0. Machine: macOS arm64, Chromium 145. Labels: SOURCE (Vite alias), PACKED (tarball built
from this branch, still numbered 1.6.1). Nothing here was tested from the registry.

## Files

- `consumer-runtime-packed.json` — PACKED, Angular 21 and 22.
- `benchmark.json` — `node scripts/bench-motion-scope.mjs --baseline <main build>`.
- `contracts.json` — successor of `../1.7/contracts.json`.

## Consumer workflows

Both live in `src/docs-snippets/orchestration.ts`, the one file the Motion Lab, the guide and the
packed consumer compile.

| Workflow                      | Exercises                                                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Details panel with async save | parallel + stagger entrance, `wait()` for the save, success/failure response, nested close stage, switch / cancel / destroy mid-run |
| Command palette               | parallel entrance, delayed stage, state-dependent exit, rapid reversal                                                              |

Before: `finished` resolves on cancellation, so each component needed handle references, a
`destroyed` flag and its own staleness check (see `imperative.page.ts`). After: neither workflow
holds a handle, flag or counter. `await` alone with a hand-made scope was sufficient; no task DSL was
added.

## Model

- **Ownership:** `injectMotionScope()` binds to the caller's `DestroyRef`; one active run per scope.
- **Cancellation:** one `AbortController` per run; players cancelled, timers cleared, every later
  step rejects inside the body.
- **Outcomes:** `completed` (`motionSkipped`), `cancelled` (`superseded` / `cancelled` /
  `destroyed` / `interrupted`), `failed`. `AnimationControls.finished` is unchanged.
- **Channels:** element + pseudo-element + written CSS property, between scoped steps only.
  `cancelActivePlayer()` (drag, `set()`, `clear()`) releases all of them for the element.

## Found during validation

Playwright WebKit: `commitStyles()` intermittently wrote the first keyframe of a delayed `translate`
animation that finished last, reproduced with plain WAAPI on three `div`s. Staggered cards stayed at
`opacity: 0`. This path is shared with the stable `moveDelay` / `moveStagger`. Guard in
`base-player.ts`; regression in `base-player.spec.ts` and `e2e/orchestration.spec.ts`.

## Performance and resources (`benchmark.json`)

Headless Chromium 145, medians of 21 runs. Setup of a scoped stagger versus a loop of
`MoveAnimator.animate()`: 10 elements 0.1 / 0.1 ms, 50 elements 0.3 / 0.3 ms, 100 elements
0.7 / 0.6 ms. 1000 scopes including their injectors: 1.5 ms. The scope scheduled 0 timers and 0 RAF
callbacks for stagger; 100 idle scopes did the same over 1 s. Cancellation left 0 animations. 500
mount/destroy cycles: 0 animations left, 61 kB heap difference after forced GC (one sample; not
proof of the absence of leaks). 100 staggered elements: frame interval p50 11.3 ms, p95 25.7 ms.

Bundle (esbuild of the built FESM, minified + gzip; Angular external — deltas only, not app sizes):
importing `MoveAnimator` or `MoveEnterDirective` grew by about 0.3 kB gzip (shared engine: outcome
marker, claims, WebKit guard). `injectMotionScope` costs about 1.3 kB gzip more than
`MoveAnimator`, and is not included when unused.

There is no "before" for orchestration itself, and no performance improvement is claimed.

## Matrix

| Area                                              | Chromium   | Firefox    | WebKit     |
| ------------------------------------------------- | ---------- | ---------- | ---------- |
| `e2e/orchestration.spec.ts` (SOURCE)              | run        | run        | run        |
| Packed runtime, Angular 21 and 22                 | run        | NOT TESTED | NOT TESTED |
| Real Safari, Android, iOS devices, screen readers | NOT TESTED | NOT TESTED | NOT TESTED |

## Known limitations

- Unscoped animations (directives, `MoveAnimator.animate()`) are not arbitrated against scoped steps
  on the same property.
- A cancelled step returns to the last committed style; it does not hold its mid-flight position.
- The reduced-motion preference is read per step; a running animation is not restarted.
- Repeated `x` on a host with an inline `transform` composes on the committed value (existing engine
  behavior).
- `moveVariants`, `moveStagger`, `*movePresence` and layout have no completion integration with the
  scope.
- Hydration: covered by the packed app (hydrates with both workflows). Destruction _during_
  hydration is NOT TESTED.

## Release readiness

Not published. Blockers (maintainer only, `docs/RELEASING.md`): the `npm-publish` GitHub environment
does not exist (verified: only `Preview` and `Production`), and the npm trusted publisher is
unverified. PR #121 proposes 1.6.2; merging this `feat:` should turn it into 1.7.0.

## Local verification

All passed on the final tree: `install --frozen-lockfile`, `lint`, `format:check`, `docs:verify`,
`contracts:check` (90 PASS, 0 FAIL, 293 NOT_TESTED, 4 known limitations), `test:coverage` (686),
`test:site`, `test:scripts`, `migrate:test`, `migrate:build`, `api:check` (130 lines added, none
removed), `pack:check`, `build:prod`, `e2e:static`, `validate:consumer`,
`validate:consumer:runtime` (47 checks per major), MCP snapshot/build/test/pack, `actionlint`.
`pnpm e2e` with `CI=1`: 436 passed, 6 skipped. That full run preceded the last `wait()` change;
`e2e/orchestration.spec.ts` (33) and both consumer validations ran after it.

One `api:snapshot` run emitted three existing unions in a different member order than `main`;
rebuilding restored it. The cause was not investigated.

## Acceptance (brief §21)

| Criteria                                                                                             | Status                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1–11 workflows, ownership, cancellation, outcomes, sequence, parallel, stagger, nesting, replacement | VERIFIED (unit, e2e, packed)                                                                                                    |
| 12–13 independent channels, conflicting writers                                                      | VERIFIED for scoped steps; unscoped writers are a documented limit                                                              |
| 14–16 `MoveAnimator` and stable directives unchanged, no unrelated features                          | VERIFIED (API diff is additive); the WebKit commit guard changes engine behaviour only when the browser commits the start frame |
| 17–18 Angular 21/22 packed, SSR, hydration, reduced motion                                           | VERIFIED; destruction during hydration NOT TESTED                                                                               |
| 19 browser evidence                                                                                  | VERIFIED in Playwright engines; physical devices NOT TESTED                                                                     |
| 20–21 resources, performance                                                                         | VERIFIED / measured; no orchestration "before" exists                                                                           |
| 22–25 Motion Lab, Doqs, MCP, contracts                                                               | IMPLEMENTED and VERIFIED locally                                                                                                |
| 26 local CI                                                                                          | VERIFIED                                                                                                                        |
| 27 GitHub Actions on the PR                                                                          | see the PR                                                                                                                      |
| 28–30 blockers reported, no publication, one change                                                  | VERIFIED                                                                                                                        |
