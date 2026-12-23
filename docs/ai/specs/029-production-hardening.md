# Spec 029 — Production hardening after the independent audit

- **Status:** in-progress
- **Created:** 2026-12-23
- **Last updated:** 2026-12-23
- **Breaks public API:** no. Five corrective behaviour changes, listed below and in `CHANGELOG.md`.
- **Related:** independent audit of 1.7.0 / `7c4b71b` (AM01 to AM11), specs 026 and 028, evidence
  `docs/v2/evidence/1.10/` (evidence directories count milestones, not releases)

## Problem / motivation

An independent audit scored production readiness 6.4/10 and listed eleven findings. #146 and the 1.8.0
release (#135) landed after it, so every finding was re-run against `ff9229f` (1.8.0) first. AM01 to
AM04 were fixed by spec 026 for the audited cases; AM05 to AM11 still reproduced. Probing the same
areas found more defects of the same families (see "Additional defects").

## Proposed solution

No new API. Each item below failed in a test before it was changed.

| Finding    | Change                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| AM01, AM07 | A host its author named always keeps a hidden copy of its text; grouping roles are not named after their text                        |
| AM02       | Exact solution of the oscillator whenever one plain step is not stable; no sub-steps, constant cost                                  |
| AM03       | The kill switch reaches scroll, parallax, smooth scroll and the drag lift; hidden-until-seen text no longer waits when motion is off |
| AM04       | Bare attributes compiled under `strictTemplates` on every supported major                                                            |
| AM05       | `moveTransform` parses CSS `<number>`: `.2rem`, `+1px`, `-.5px`, `1e2px`                                                             |
| AM06       | Non-finite ranges throw; a non-finite source holds the last value                                                                    |
| AM08       | Root-cause layout fix plus an overflow test over nine widths                                                                         |
| AM09       | README examples extracted and compiled against the packed library                                                                    |
| AM10, AM11 | Version-free support policy and catalog-derived claims, both checked in CI                                                           |

### Additional defects

1. `[moveDisabled]="false"` overrode `provideMovement({ disabled: true })`, against the documented order.
2. Hover, tap and focus left their styles behind when motion was turned off mid-gesture.
3. `move`, `moveEnter` and `moveAnimation` started an animation on a host destroyed in the same tick.
4. `onDone` fired when the first easing group finished, not the last.
5. `*movePresenceFor` threw on duplicate items.
6. Loops, scroll and parallax ignored a reduced-motion change while running; `moveVariants` read it once.
7. `SmoothScrollService.scrollTo()` did nothing under reduced motion.
8. `moveParallax` was documented as reactive but read its inputs once.
9. No directive was ever tree-shaken: `MOVEMENT_DIRECTIVES` was a top-level array spread, which
   bundlers keep together with everything it references (one directive cost 32 kB gzipped).

### Behaviour changes to call out

- The kill switch now beats `moveDisabled="false"` (as documented).
- `moveTransform` throws on non-finite ranges, and holds its last value on a `NaN` source.
- `moveText` stops naming `region`, `group`, `form`, `article` and `note` after their own text.
- Loops, scroll and parallax stop at once when the OS preference turns on.
- `onDone` with per-property easings fires once, after the last property.

## Out of scope

New animation features, a shared frame scheduler, engine-versus-engine cancellation (spec 013), Analog 3,
dependency upgrades, publishing, deploying, tags, `projects/movement/package.json` version, and
physical-device or screen-reader sessions (not available here).

## Acceptance criteria

- [x] AM01 to AM11 re-run and recorded in `docs/v2/evidence/1.10/README.md` with a status each.
- [x] Every library change has a test that failed before it.
- [ ] Accessibility trees checked in Chromium, Firefox and WebKit against the built package (WebKit: CI).
- [x] Packed package compiles and runs (SSR, hydration, routing, teardown) on Angular 21 and 22.
- [x] No page-level horizontal overflow at 320 to 1440 px on the routes in the finding.
- [x] Bundle sizes measured from production builds, with a budget check.
- [x] Existing suites pass; lint, format, docs, API and pack checks pass.
- [x] CHANGELOG, STATE, ROADMAP and ARCHITECTURE updated.

## Implementation plan

- [x] 1. `engines/spring-step.ts`, `engines/css-value.ts`, `values/move-values.ts`.
- [x] 2. `directives/move-text.directive.ts`, `scripts/a11y-move-text.mjs`.
- [x] 3. `engines/motion-preference.ts` and the directives that must react to it.
- [x] 4. Lifecycle fixes: interaction directives, destroyed hosts, grouped `onDone`, duplicate keys.
- [x] 5. Consumer fixtures: strict templates, README examples, SSR and hydration.
- [x] 6. Site layout, claims, policies and their checks.
- [x] 7. Bundle measurement, evidence, CI wiring.

## Verification notes

See `docs/v2/evidence/1.10/README.md`.
