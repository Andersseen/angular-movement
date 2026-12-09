# Spec 026 — Production quality gate and audit closure

- **Status:** in-progress
- **Created:** 2026-12-09
- **Last updated:** 2026-12-09
- **Breaks public API:** no (one additive input write type: `moveText` accepts `''`)
- **Related:** independent audit (2026-12-04, 72.2/100, PARTIAL), specs 024/025, plans
  `docs/v2/plans/1.8-reactive-performance.md` and `1.9-tooling-readiness.md`, evidence
  `docs/v2/evidence/1.9/`

## Problem / motivation

The audit's concrete defects (AM-001 to AM-011) were fixed in spec 024. What remained was evidence
rather than code: long-running runtime behaviour, resource ownership, reactive springs under hostile
input, smooth scroll against native input, accessibility beyond axe, and release operations. Each of
those areas was measured first; code changed only where a measurement or a test reproduced a defect.

The original audit document is not in this workspace. Reconciliation uses the AM-001 to AM-011 records
in `docs/v2/evidence/1.7/README.md` and the tests they cite.

## Proposed solution

Fix what was reproduced, add the harnesses that reproduce it, and gate on the bounded invariants:

- springs (live `moveSpringValue` and precomputed `moveSpring`) sub-step when one step is unstable;
  non-finite and invalid inputs are contained; `moveSpringValue` honours the global kill switch and a
  reduced-motion change mid-flight;
- `moveText` keeps text exposed once on every host type, and the bare attribute type-checks;
- the experimental `SmoothScrollService` runs no idle frames and leaves zoom, horizontal wheels and
  late reduced-motion to the browser;
- the release workflow refuses a stale duplicate Release PR;
- `scripts/perf/lifecycle.mjs` and `scripts/a11y-move-text.mjs` measure the built library in real
  engines; a short subset is required in CI, the long runs are in `perf.yml`.

```html
<h2 moveText>Now type-checks under strictTemplates</h2>
<p moveText>Stays readable to assistive technology</p>
```

## Out of scope

New animation features, a shared frame scheduler (measurements did not call for one), a new physics
engine, Analog 3 (blocked by Doqs), publishing anything, version bumps, tags, closing/deleting release
objects, physical devices and screen readers (not available here).

## Acceptance criteria

- [x] AM-001…AM-011 reconciled; no fix re-implemented (`docs/v2/evidence/1.9/README.md`).
- [x] Every library change has a regression test that fails on 1.7.0 (checked by swapping the old file in).
- [x] Hidden-tab, retargeting, destroy, two owners, derived chains covered (`move-values.spec.ts`).
- [x] Built library: 0 idle frames, nothing pending after 1,000 mount/destroy cycles, finite springs
      across suspension (`scripts/perf/lifecycle.mjs`, recorded JSON in the evidence directory).
- [x] 30-minute session measured with intermediate samples.
- [x] Smooth scroll measured against native input in Chromium, Firefox and WebKit.
- [x] `moveText` accessibility tree verified in three engines and in the packed consumer.
- [x] Stale Release PR guard with tests; npm trusted publishing state verified from the 1.7.0 run.
- [x] Contract inventory `docs/v2/evidence/1.9/contracts.json` (gate reads the newest directory).
- [x] STATE.md describes the present; history archived in `STATE-HISTORY.md`.
- [ ] GitHub Actions green on the PR.

## Implementation plan

- [x] 1. `engines/spring-step.ts` (+ spec); `engines/spring-player.ts`; `values/move-values.ts`.
- [x] 2. `scroll/smooth-scroll.service.ts` (+ spec).
- [x] 3. `directives/move-text.directive.ts` (+ spec); packed fixture check.
- [x] 4. `scripts/release/release-pr.mjs`, `cli.mjs check-release-pr`, `release.yml` step, tests.
- [x] 5. `scripts/perf/lifecycle.mjs`, `scripts/a11y-move-text.mjs`, `ci.yml` job, `perf.yml`.
- [x] 6. Docs: accessibility, signals, experimental guides; `RELEASING.md`; `CHANGELOG.md`; STATE.
- [x] 7. Evidence directory 1.9 with raw reports.

## Verification notes

See `docs/v2/evidence/1.9/README.md` (commands, environment, raw JSON, limitations).

## Follow-ups (out of scope, noted for later)

- Physical iOS Safari / Android Chromium and VoiceOver / NVDA passes (manual script in the evidence).
- Real `visibilitychange` in an automated browser (not possible with Playwright today).
- Smooth-scroll interpolation per elapsed time instead of per frame, if it is kept.
- Analog 3 once `@doqs/analog` supports it.
