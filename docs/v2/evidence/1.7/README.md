# 1.7 evidence — production reliability and release integrity (spec 024)

Baseline `main` @ `f7859159bb8872e20391bc26933112fdcd4fb969`, source 1.6.1, npm 1.2.0, MCP source
0.2.0 / npm 0.1.0. Machine: macOS, Chromium 145. Labels: SOURCE (Vite alias), PACKED (tarball built
from this branch, still numbered 1.6.1), REGISTRY (installed from npm).

- `consumer-runtime-packed.json` — PACKED, Angular 21 and 22, all checks pass.
- `consumer-runtime-registry-1.2.0.json` — REGISTRY 1.2.0; percentage loop, graphemes, bare drag and
  four layout scenarios fail on both majors. The final "teardown" failure there is a consequence of
  an earlier failed step, not a separate finding.
- `contracts.json` — 71 → 80 PASS, 0 FAIL, 295 → 293 NOT_TESTED, 3 known limitations.

## Remediation matrix

| ID                           | Reproduction                                          | Root cause                                                                                                                        | Fix and regression tests                                                            | Status                                | Remaining limits                                                                                                                     |
| ---------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| AM-001 percentage transforms | REGISTRY: keyframes `[null,null]`                     | `Number('-50%')` in the composer; also rotate, scale, blur, spring snap                                                           | `engines/css-value.ts`; `css-value.spec.ts`, packed loop check, static marquee test | Verified                              | rotate/scale/blur/mixed units unit-tested only; `var()`/`calc()` scale not folded into a base transform; Chromium only               |
| AM-002 graphemes             | REGISTRY: family emoji split into 7 units             | code-point spread                                                                                                                 | `split-graphemes.ts`; unit + packed check                                           | Verified                              | Chromium/Node ICU; no screen reader                                                                                                  |
| AM-003 bare drag             | REGISTRY: 26.9 px off by gesture 2                    | fixed earlier in source                                                                                                           | packed 6-gesture contract                                                           | Protected; npm still defective        | mouse only                                                                                                                           |
| AM-004 release               | run 45212792779: only `prepare` ran                   | unprefixed action outputs; also dispatch chain skipped by implicit `success()`; consumers rebuilt instead of testing the artifact | `release.yml`, `stages.mjs`; `pipeline.test.mjs`                                    | Implemented, simulated                | not executed on GitHub; dispatch skip reasoned from documented semantics; trusted publisher unverified; no `npm-publish` environment |
| AM-005 layout                | REGISTRY: mid-FLIP, scroll, shared origin, hover fail | fixed earlier in source                                                                                                           | existing packed checks, now run against the registry too                            | Protected; npm still defective        | —                                                                                                                                    |
| AM-006 MCP                   | npm 0.1.0 over stdio: 4 tools                         | `mcp-v0.2.0` never tagged                                                                                                         | `stdio.spec.ts`, snapshot drift check, CI job                                       | Prepared                              | not published; token auth unchanged                                                                                                  |
| AM-007 accessibility         | axe on 44 routes at 2 widths                          | `aria-label` replaced visible text (drag, in-view, parallax); Doqs playground `<pre>`; also light-theme badge contrast            | `e2e/accessibility.spec.ts`                                                         | Verified by axe + keyboard automation | not WCAG conformance; no screen reader or voice control                                                                              |
| AM-008 CLI parsing           | `jsonIndex + 1 = 0` excluded the major                | hand-written parser                                                                                                               | `lib/consumer-args.mjs` + tests                                                     | Verified                              | —                                                                                                                                    |
| AM-009 depth                 | layout-geometry 20% statements / 15% branches         | no unit tests                                                                                                                     | 96.9% / 90.9%                                                                       | Improved                              | modelled `DOMMatrix`; 293 cells untested                                                                                             |
| AM-010 dependencies          | CI logs of #117, #118                                 | #117: ng-packagr 22.3 changes the `.d.ts` rollup text; #118: TypeScript 7 unsupported by Angular 22 and typescript-eslint         | Dependabot ignores TS major/minor                                                   | Diagnosed                             | updates not applied; not reproduced locally; #114 and #119 had no failing checks                                                     |
| AM-011 static tests          | two serial 119-request tests                          | content checks went through workerd                                                                                               | disk checks + 4-way bounded route sweep                                             | Verified locally                      | the audit's slow-machine condition was not reproduced                                                                                |

## Bounded performance samples

Chromium headless against the dev server, 3 rounds of 15 interactions, heap read after forced GC.

| Route                          | Heap MB (start, rounds 1–3) | DOM nodes          | Running animations after settling | Long tasks |
| ------------------------------ | --------------------------- | ------------------ | --------------------------------- | ---------- |
| `/demos/text` (replay)         | 27.1, 27.7, 27.8, 27.8      | 890, 915, 915, 915 | 0                                 | 0          |
| `/demos/presence` (tab switch) | 26.9, 27.4, 27.4, 27.5      | 833, 846, 846, 846 | 0                                 | 0          |

Home page with the marquee running: frame time p50 10.8 ms, p95 27 ms, max 27.3 ms (180 frames,
headless). There is no "before" figure: the old marquee did not move. Not measured: drag and layout
frame pacing beyond `e2e/layout-perf.spec.ts`, RAF counts, long-duration memory, physical devices.
These samples do not establish the absence of leaks.
