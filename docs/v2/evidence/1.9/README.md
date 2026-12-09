# 1.9 evidence — production quality gate (spec 026, after library 1.7.0)

Evidence directories count milestones, not releases: this is the milestone after 1.7.0, whatever
version release-please proposes for it (fixes only → 1.7.1; the maintainer may choose
`Release-As: 1.8.0`). Nothing here was published.

| Item              | Value                                                                                                                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline          | `main` @ `3e9793283e844d08bca829cba324e6b6849493c4` (after PR #133), library 1.7.0, MCP 0.2.0                                                                                                         |
| npm               | `angular-movement` `latest` 1.7.0 (provenance) · `angular-movement-mcp` `latest` 0.1.0                                                                                                                |
| Machine           | macOS 27.2 arm64, Apple M4 (10 cores), 16 GB, Node 22.23.1                                                                                                                                            |
| Browsers          | Playwright Chromium 159.0.8154.6, Firefox 159.0, WebKit 27.2 — all headless                                                                                                                           |
| Angular           | 22.3.2 (harnesses); consumers 21 and 22 via `validate:consumer*`                                                                                                                                      |
| Evidence levels   | SOURCE (Vite alias), BUILT (`dist/movement` FESM, same bytes as PACKED), PACKED, REGISTRY                                                                                                             |
| Independent audit | `Angular-Movement-Independent-Audit.md` is **not in this workspace**; reconciliation uses the AM records in `../1.7/README.md`. Its 72.2/100 PARTIAL score is unchanged and no new score is computed. |

## Files

| File                                                      | What                                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `contracts.json`                                          | Contract inventory (successor of `../1.8/contracts.json`); gate: `pnpm contracts:check` |
| `lifecycle-branch.json`                                   | `scripts/perf/lifecycle.mjs --cycles 1000`, this branch, Chromium                       |
| `lifecycle-baseline-1.7.0.json`                           | the same run against `ng build movement` of `main` (1.7.0) — the comparable baseline    |
| `session-30min.json`                                      | `--scenarios session --minutes 30 --sample-seconds 60`, this branch, Chromium           |
| `lifecycle-mount-3000.json`                               | 3,000 mount/destroy cycles, heap sampled every 300 (heap follow-up)                     |
| `lifecycle-firefox.json`, `lifecycle-webkit.json`         | bounded scenarios in the other engines                                                  |
| `a11y-move-text-branch.json`, `a11y-move-text-1.7.0.json` | accessibility trees, three engines, both builds                                         |

## AM-001 to AM-011 reconciliation

| Finding               | State before this milestone            | Now                                                                                                                                                     |
| --------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AM-001 % transforms   | Verified in source/packed              | **VERIFIED on REGISTRY 1.7.0** (release run 47798162221 attempt 3, "Percentage loop", Angular 21 + 22). Not reimplemented.                              |
| AM-002 graphemes      | Verified                               | **VERIFIED on REGISTRY 1.7.0**; accessibility of split text re-examined below (new defect found on generic hosts).                                      |
| AM-003 bare drag      | Protected; npm (1.2.0) still defective | **VERIFIED on REGISTRY 1.7.0** ("Bare moveDrag … worst error 0.00 px").                                                                                 |
| AM-004 release        | Implemented, simulated, never executed | **VERIFIED in production**: OIDC publish, provenance, registry acceptance and GitHub finalisation ran for 1.7.0. New: stale duplicate Release PR guard. |
| AM-005 layout         | Protected; npm still defective         | **VERIFIED on REGISTRY 1.7.0** (layout dashboard, shared handover, layout + drag checks).                                                               |
| AM-006 MCP            | Prepared, not published                | Source re-verified (31 tests, stdio, pack). **BLOCKED — REQUIRES MAINTAINER ACTION** (npm still 0.1.0; OIDC not configured).                            |
| AM-007 accessibility  | axe + keyboard automation              | Extended: accessibility-tree verification of `moveText` in three engines found and fixed a real defect. Screen readers NOT_TESTED.                      |
| AM-008 CLI parsing    | Verified                               | Unchanged (tests still pass).                                                                                                                           |
| AM-009 contract depth | 90 PASS / 293 NOT_TESTED               | 102 PASS / 285 NOT_TESTED / 0 FAIL — targeted, not exhaustive.                                                                                          |
| AM-010 dependencies   | Diagnosed                              | No open Dependabot PRs on 2026-12-09 (#127–#131 closed after #126). Analog 3 still blocked by `@doqs/analog` 0.11 (DEFERRED).                           |
| AM-011 static tests   | Verified locally                       | Unchanged.                                                                                                                                              |

## Defects reproduced and fixed

Every row has a test that **fails on the 1.7.0 file** (checked by swapping the old source back in)
and passes on this branch.

| Area                         | Defect (1.7.0)                                                                                                                                                                                                          | Root cause                                                                                                                      | Fix                                                                                                                                     | Proof                                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Springs                      | `{ stiffness: 500, damping: 30, mass: 0.2 }` grows to 1e156 at 60 fps; NaN at 30 fps. Precomputed `moveSpring` emitted up to 600 flickering keyframes.                                                                  | One explicit Euler step per frame; unstable when `dt·max(c/m, √(k/m))` is large                                                 | `engines/spring-step.ts`: sub-steps of at most `0.5 / max(c/m, √(k/m))`; defaults keep 1 step/frame, keyframes bit-identical            | `spring-step.spec.ts` (672-config grid, 0 divergent), `move-values.spec.ts`, `spring-player.spec.ts` (3 fail on 1.7.0) |
| Springs                      | NaN/Infinity source → frames forever, value NaN forever                                                                                                                                                                 | `NaN <= x` never true, velocity poisoned                                                                                        | hold last finite value, no frames, recover                                                                                              | 18 of 22 new `moveSpringValue` cases fail on 1.7.0                                                                     |
| Springs                      | `mass: 0`, `stiffness ≤ 0`, `damping < 0`/NaN, `velocity: NaN` → NaN                                                                                                                                                    | no validation                                                                                                                   | defaults + one dev warning per distinct problem                                                                                         | same                                                                                                                   |
| Springs                      | `precision: 0` / `1e-15` never comes to rest                                                                                                                                                                            | float can sit 1 ulp away                                                                                                        | floor `1e-6`                                                                                                                            | same                                                                                                                   |
| Springs                      | `provideMovement({ disabled: true })` ignored                                                                                                                                                                           | `MOVEMENT_CONFIG` never read                                                                                                    | read it                                                                                                                                 | same                                                                                                                   |
| Springs                      | reduced motion turned on mid-flight ignored until the next source change                                                                                                                                                | preference read only on retarget                                                                                                | live `MediaQueryList.matches` per frame (no listener)                                                                                   | same                                                                                                                   |
| `moveText`                   | `<p moveText>` / `<span moveText>` expose an **empty paragraph / nothing** in Chromium, Firefox and WebKit                                                                                                              | glyphs `aria-hidden`; `aria-label` is prohibited on generic/paragraph roles                                                     | visually hidden copy on non-nameable hosts; `aria-label` kept for headings/buttons/links/nameable roles; author label never overwritten | `a11y-move-text-*.json`, `move-text.directive.spec.ts`, packed check "moveText on a generic host"                      |
| `moveText`                   | bare `<h2 moveText>` fails `strictTemplates` (TS2322)                                                                                                                                                                   | input write type                                                                                                                | transform `'' → 'fade-up'` (additive write type)                                                                                        | spec compiles only with the fix                                                                                        |
| Smooth scroll (experimental) | 120 frames / 2 s while idle; `preventDefault` on ctrl+wheel (pinch-zoom) and horizontal wheels; Firefox line-mode wheel moved 3 px/notch; flings stacked and survived a new touch; reduced motion read only at `init()` | permanent RAF loop; second momentum loop; no wheel filtering                                                                    | one on-demand loop with momentum folded in; native for ctrl/horizontal/late reduced motion; `deltaMode` → px                            | 8 unit cases fail on 1.7.0; harness "scroll" scenario: 4 invariants fail on 1.7.0, 0 on branch                         |
| Release                      | duplicate `v1.7.0` Release PR (#132) after #121 merged during #126's release-please run                                                                                                                                 | concurrency serialises runs, not human merges; release-please force-pushed the branch after the merge and could not reopen #121 | `prepare` rejects an open Release PR not above the released version before writing metadata                                             | `release-pr.test.mjs`, `workflow.test.mjs`; procedure in `docs/RELEASING.md`                                           |

Verified unchanged (pinned by new tests, no defect): hidden-tab resume (continues from the held value,
no jump, 48 frames to settle on both builds), 1,000 rapid retargets keep ≤ 1 pending frame, derived
spring → computed → spring chains settle with 0 frames left, destroying one of two owners leaves the
other running, smooth-scroll re-init after destroy leaves no listener.

## Performance and resources (built library, Chromium, headless)

Same harness, same machine, consecutive runs; "baseline" is `main` (1.7.0) built the same way.

| Measurement                                                                                                                       | Branch                                                                                                                                                                                                                                                          | 1.7.0                              |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Dashboard, 1/10/50/100 springs retargeted every 250 ms for 4 s: frame interval p50 / p95 / max                                    | 16.7 / 16.8 / 16.8 ms at every size                                                                                                                                                                                                                             | identical                          |
| Same, library frames during 2 s idle after settling                                                                               | 0 at every size                                                                                                                                                                                                                                                 | 0                                  |
| 1/10/50/100/300 springs retargeted at once (median of 5): setup                                                                   | 0.1 / 0.1 / 0.3 / 0.5 / 0.5 ms                                                                                                                                                                                                                                  | 0.0 / 0.1 / 0.3 / 0.3 / 0.5 ms     |
| Same: script time during the 1.5 s transition                                                                                     | 8.5 / 14.5 / 17 / 41 / 59 ms                                                                                                                                                                                                                                    | 10 / 11 / 20 / 25 / 56 ms          |
| Same: frame p95, long tasks                                                                                                       | 16.7–16.8 ms, 0 long tasks                                                                                                                                                                                                                                      | same                               |
| 1,000 mount/destroy cycles of a view with every directive family + a motion scope run (half destroyed mid-run), sampled every 100 | pending frames, timers, intervals, animations: 0 at every sample; DOM nodes 611 and JS listeners 14 at every sample; observed targets 1 at every sample (one app-level `MutationObserver` on `#document`, present before the first mount, not from the library) | identical counts                   |
| Same: heap after 2 forced GCs, cycle 0 → 100 → 1000                                                                               | 8.26 → 9.45 → 9.72 MB                                                                                                                                                                                                                                           | 8.25 → 9.42 → 9.70 MB              |
| Smooth scroll: frames in 2 s idle / in 1 s after settling                                                                         | 0 / 0                                                                                                                                                                                                                                                           | 120 / 60                           |
| Smooth scroll: 600 px wheel to rest (lerp 0.1) vs native                                                                          | 1.37 s vs immediate (native wheel in headless Chromium is not animated)                                                                                                                                                                                         | never "at rest" (loop never stops) |

Reading these honestly:

- An Apple M4 never dropped a frame in these workloads, so the frame numbers show no regression, not
  headroom on low-end devices. No CPU throttling or physical low-end device was measured.
- Script time differences between builds are within run-to-run noise at these magnitudes; no
  performance improvement is claimed for springs.
- Heap: most growth happens in the first 100 cycles (JIT compilation, Angular template caches); cycles
  100–1000 add ≈ 0.3 KB/cycle on **both** builds. See "Heap follow-up" below. One forced-GC series is not
  proof that nothing leaks.

### Heap follow-up (3,000 cycles)

Heap after forced GC, KB, every 300 cycles: 6604 → 9065 → 9212 → 9260 → 9297 → 9330 → 9339 → 9353
→ 9362 → 9367 → 9386. The increments shrink (147, 48, 37, 33 … 5–19 KB per 300 cycles), the
shape of caches filling rather than a per-cycle leak (which would be linear); DOM nodes, listeners,
frames, timers and animations stay flat. Retaining paths were **not** analysed with heap snapshots, so
this is a characterisation, not a proof of leak freedom.

### 30-minute session (`session-30min.json`)

50 live springs retargeted every second, a view from the three-view rotation mounted every second and
destroyed 600 ms later (every third one runs a motion scope), sampled every 60 s for 1802 s.

- Frame p95 16.7–16.8 ms in every sample; 0 console errors; 0 invariant failures.
- Resource counts cycle with the workload phase and do not trend: pending frames 50–52 while springs
  move, timers 0, intervals 1 (the harness's own), animations 0–51, JS listeners 14–133.
- Heap after GC, same-phase samples: 9.46 MB (1 min) → 9.53 (7 min) → 9.70 (13 min) → 9.81 (27 min)
  → 9.82 MB (30 min) — the same slow, flattening growth as above.
- After teardown: 0 frames, 0 timers, 0 intervals, 0 animations, 14 listeners, 9.82 MB.
- **Limitation:** from ≈ 14 to ≈ 25 min the harness's `setInterval` stopped firing (no retargets, no
  mounts, pending frames fell to 0). The page itself was idle, which points at host-level throttling
  of the headless browser while the Mac idled; the library cannot stop a page timer. The effective
  loaded duration was ≈ 20 of the 30 minutes. The scheduled CI run (`perf.yml`) repeats it on a
  dedicated runner.

## Hidden tab

Playwright keeps every page `visible`: CDP `Page.setWebLifecycleState: frozen`, minimising the window
(headless and headed, with background throttling re-enabled) and opening a covering tab all left
`requestAnimationFrame` running at 16.7 ms. The harness therefore suspends frames in-page (callbacks
are held for 3 s and delivered with the real timestamp of the next frame), which is exactly the input
the library receives after a background tab returns. The source was retargeted while suspended.

Result (both builds): the value is unchanged while suspended, the first resumed frame moves one
capped 40 ms step (70.28 → 72.73, continuing its momentum), it settles on the new target in 48
frames, all values finite, 0 frames afterwards. A real `visibilitychange` remains **NOT_TESTED**.

## Smooth scroll recommendation

**Retain as experimental, narrowed, and do not promote.** After the fixes it no longer costs anything
while idle and no longer fights keyboard, focus, anchor, programmatic, zoom or horizontal input
(verified in Chromium, Firefox and WebKit). Remaining reasons it should not become stable: lerp is per
frame (faster at 120 Hz), touch momentum has never been tested on a physical device, and it replaces
a native behaviour whose own smooth scrolling (`scroll-behavior: smooth`) covers most needs. Redesign
(time-based interpolation) or deprecation is a decision for a later milestone with real-device data;
nothing here supports deprecating it now.

## Accessibility

| Check                                                                                                     | Result                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moveText` accessibility tree, Chromium/Firefox/WebKit, built library (`scripts/a11y-move-text.mjs`)      | 1.7.0: heading OK; `<p>` → empty paragraph; `<span>` → nothing; emoji paragraph → empty. Branch: every host exposes its full text exactly once (12/12 failures → 0). |
| Packed consumer, Angular 21/22                                                                            | new check "moveText on a generic host: bare attribute, text exposed once"                                                                                            |
| Existing axe + keyboard suite (`e2e/accessibility.spec.ts`)                                               | still passes (see local verification)                                                                                                                                |
| Screen readers (VoiceOver, NVDA), voice control, forced colors on real OS, 200 % zoom with assistive tech | **NOT_TESTED**                                                                                                                                                       |

## Browser and device matrix

| Area                                                      | Chromium               | Firefox      | WebKit       | Real Safari / iOS / Android |
| --------------------------------------------------------- | ---------------------- | ------------ | ------------ | --------------------------- |
| Lifecycle harness (mount, hidden, scroll) — built library | run (also required CI) | run          | run          | NOT_TESTED                  |
| Dashboard / spring load, heap, 30-min session             | run                    | — (no CDP)   | — (no CDP)   | NOT_TESTED                  |
| `moveText` accessibility tree                             | run                    | run          | run          | NOT_TESTED                  |
| Existing e2e (`e2e/*.spec.ts`, SOURCE)                    | run                    | run (subset) | run (subset) | NOT_TESTED                  |
| REGISTRY 1.7.0 runtime (47 checks)                        | run in release CI      | —            | —            | NOT_TESTED                  |

### Manual script for physical devices and screen readers (not executed)

1. Install the next published version in `validation/consumer-runtime` (`--registry <version>`), serve
   it on the LAN, open on iOS Safari 18+ and Android Chrome.
2. Drag the bare-drag box six times in one direction; it must move exactly with the finger. Fling the
   smooth-scroll demo (`/demos/smooth-scroll`), touch again mid-fling: it must stop at once.
3. Rotate the device mid-layout animation; cards must land on the grid.
4. VoiceOver (macOS Safari, iOS) and NVDA (Firefox, Windows): read `/demos/text` and a `<p moveText>`
   page by line; each text is read once. Toggle the drag demo's keyboard alternative and the presence
   modal; focus must stay inside and return on close.
5. Record OS, browser and assistive-technology versions with the result; until then these rows stay
   NOT_TESTED.

## Release, MCP and dependencies

- **npm authentication:** resolved by the maintainer between attempt 1 (`ENEEDAUTH`) and attempt 3 of
  run 47798162221. 1.7.0 carries SLSA provenance (`npm view angular-movement@1.7.0 dist.attestations`).
  `npm-publish` exists with no protection rules — restricting it to `main` is recommended.
- **Release Please:** root cause and guard above; PR #132 is already merged (empty commit `99a5f4a`)
  and #133 made that case green. Nothing to reconcile today.
- **Next Release PR:** this branch's library commits are `fix:`, so release-please proposes 1.7.1.
  A grouped 1.8.0 needs a `Release-As: 1.8.0` footer (`docs/RELEASING.md`).
- **MCP:** source 0.2.0 verified locally (snapshot regenerates identically, build, 31 tests including
  stdio, pack). npm still 0.1.0. `MCP_NPM_AUTH` unset and `npm-publish-mcp` missing, so a tag today
  would use `NPM_TOKEN`. Maintainer steps in `docs/RELEASING.md`.
- **Dependencies:** no open PRs at all on 2026-12-09 (Dependabot #127–#131 were closed after the #126
  batch). Analog 3 was not attempted: the repo pins `@doqs/analog` 0.11.0, and the newest release,
  0.16.0, still peers on `@analogjs/content ^2.9.2`, so Analog 3.0.1 has no compatible Doqs (and a
  previous trial lost the prerendered HTML). **DEFERRED, not forced.** Doqs 0.11 → 0.16 is a site-only
  0.x upgrade that changes no Analog constraint; it belongs in its own PR (DEFERRED).

## Local verification

All on this machine, on the final tree unless noted:

| Command                                                                                | Result                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                                       | pass                                                                                                                                                                                                                                                                                                       |
| `pnpm run lint` · `format:check` · `docs:verify`                                       | pass                                                                                                                                                                                                                                                                                                       |
| `pnpm run contracts:check`                                                             | 102 PASS, 0 FAIL, 285 NOT_TESTED, 4 KNOWN_LIMITATION                                                                                                                                                                                                                                                       |
| `pnpm run test:coverage`                                                               | 732 tests in 52 files; 94.25 % statements, 87.11 % branches                                                                                                                                                                                                                                                |
| `pnpm run test:site` · `test:scripts` · `migrate:test` · `migrate:build`               | 43 · 142 · 19 tests; build pass                                                                                                                                                                                                                                                                            |
| `ng build movement` · `api:check` · `pack:check`                                       | pass; API diff = `moveText` write type gains `""` (additive) + one JSDoc line                                                                                                                                                                                                                              |
| `mcp:test` · `mcp:pack:check`                                                          | 31 tests; pack pass                                                                                                                                                                                                                                                                                        |
| `build:prod`                                                                           | pass                                                                                                                                                                                                                                                                                                       |
| `CI=1 pnpm e2e`                                                                        | 435 passed, 6 skipped (existing CI-only WebKit input skips), 1 failed: `workbench.spec.ts` asserted the smooth-scroll demo _always_ had a pending frame — the idle loop this milestone removes. Rewritten to assert 0 frames at rest, a wheel wakes it, leaving destroys it; the file then passed (38/38). |
| `pnpm e2e:static`                                                                      | first run 2 failures (home marquee, docs → demo) caused by a stale production artifact; after rebuilding, 73/73 passed and the two tests passed 3/3                                                                                                                                                        |
| `validate:consumer`                                                                    | Angular 21 and 22 pass (PACKED)                                                                                                                                                                                                                                                                            |
| `validate:consumer:runtime`                                                            | 48 checks per major (PACKED), including the new generic-host `moveText` check                                                                                                                                                                                                                              |
| `scripts/perf/lifecycle.mjs` Chromium / Firefox / WebKit, `scripts/a11y-move-text.mjs` | 0 invariant failures; reports in this directory                                                                                                                                                                                                                                                            |
| `actionlint`                                                                           | pass                                                                                                                                                                                                                                                                                                       |

GitHub Actions results are on the PR.
