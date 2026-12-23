# 1.10 evidence — production hardening (spec 029, after library 1.8.0)

Evidence directories count milestones, not releases. Nothing here was published.

| Item            | Value                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Baseline        | `main` @ `ff9229f8f0e8fa5ba4cbe3070d216effcc640ab3`, library 1.8.0 (npm `latest`, 2026-12-22)        |
| Machine         | Fedora Linux 44, aarch64, 6 cores, 9 GB, Node 24.21.0, pnpm 10.30.1                                  |
| Browsers        | Playwright 1.65 headless: Chromium 159.0.8154.6, Firefox 159.0. WebKit does not start on this system |
| Packed Angular  | 21.2.28 (TypeScript 5.9.3) and 22.3.4 (TypeScript 6.0.3)                                             |
| Evidence levels | SOURCE (Vite alias), BUILT (`dist/movement`), PACKED (`npm pack` tarball), REGISTRY (npm 1.8.0)      |

## Audit findings

| Finding                          | On 1.8.0                                                                                        | Now                                                                                                   | Regression coverage                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| AM01 `moveText` on generic hosts | Fixed in 1.8.0 for unnamed hosts; nodes not restored on destroy, empty host left residue        | FIXED AND VERIFIED                                                                                    | `a11y-move-text.mjs` (BUILT), `production-hardening.spec.ts`, runtime consumer (PACKED)     |
| AM02 spring stability            | Fixed for the audited cases; past the sub-step cap still `NaN`, and uneven frames gained energy | FIXED AND VERIFIED: exact solution when one step is unstable                                          | `spring-step.spec.ts` (400 random springs, exact solution, four frame rates)                |
| AM03 global disable              | Fixed for springs; scroll, parallax, in-view, text, smooth scroll and drag lift ignored it      | FIXED AND VERIFIED                                                                                    | `production-hardening.spec.ts`, runtime consumer "Kill switch"                              |
| AM04 bare `moveText`             | Fixed in 1.8.0                                                                                  | ALREADY FIXED AND VERIFIED; permanent coverage added                                                  | `validation/consumer/src/strict-templates.ts` on 21 and 22 (PACKED)                         |
| AM05 `moveTransform` numbers     | Reproduced (`.2rem`, `+1px`, `-.5px`, `1e2px`)                                                  | FIXED AND VERIFIED                                                                                    | `move-values.spec.ts`                                                                       |
| AM06 non-finite ranges           | Reproduced                                                                                      | FIXED AND VERIFIED                                                                                    | `move-values.spec.ts`                                                                       |
| AM07 named hosts                 | Reproduced; also `aria-labelledby`, `region`, headings, buttons and links                       | FIXED AND VERIFIED in Chromium and Firefox; WebKit runs in CI job `runtime-lifecycle`                 | `a11y-move-text.mjs`                                                                        |
| AM08 `/docs` overflow            | Reproduced: 440 px at 390; also 320 to 430                                                      | FIXED AND VERIFIED. Cause: a `1fr` grid track cannot go below its longest word                        | `responsive.static.spec.ts`: 19 routes × 9 widths on the production site                    |
| AM09 README snippets             | Reproduced (`Signal` not imported)                                                              | FIXED AND VERIFIED                                                                                    | `validate-consumer.mjs` compiles every complete block and template of both READMEs (PACKED) |
| AM10 SECURITY.md                 | Reproduced (0.5.x)                                                                              | FIXED AND VERIFIED: names no version                                                                  | `check-docs-drift.mjs`                                                                      |
| AM11 claims                      | Reproduced: hero (twice), README count, sidebar count; also the npm description                 | FIXED AND VERIFIED. Version labels already said "source"; Get started now explains released vs `main` | `check-docs-drift.mjs`                                                                      |

With the new specs copied onto the 1.8.0 source, 67 of their 142 tests fail. On this branch all pass.

`never replaces an author aria-label` is the one existing assertion that changed: it expected a named
`<span>` to have no readable copy, which is finding AM07.

## Tree shaking (new finding, P1)

`MOVEMENT_DIRECTIVES = [...STABLE, ...EXPERIMENTAL]` was a top-level array spread. Bundlers must assume
a spread runs an iterator, so the constant stayed in every bundle together with all the directives it
lists. `"sideEffects": false` does not help once anything is imported from the file. Present since the
stable/experimental split (spec 013).

Production `ng build` of a small Angular 22 app, difference with the same app without the library
(`scripts/measure-bundle.mjs`, `bundle.json`), in kB:

| App                                               | 1.8.0 minified | 1.8.0 gzip | Now minified | Now gzip | Now brotli | Budget (gzip) |
| ------------------------------------------------- | -------------: | ---------: | -----------: | -------: | ---------: | ------------: |
| Baseline, no library (absolute)                   |          93.36 |      30.94 |        93.36 |    30.94 |      27.99 |               |
| One directive (`moveEnter`)                       |         111.44 |      32.11 |        35.90 |    12.17 |      10.88 |         13.40 |
| Hover and tap                                     |         111.46 |      32.13 |        41.21 |    13.28 |      11.84 |         14.60 |
| `moveValue` + `moveTransform`                     |         115.87 |      34.03 |        12.45 |     4.83 |       4.24 |          5.30 |
| `moveSpringValue`                                 |         116.39 |      34.03 |        14.93 |     5.58 |       5.02 |          6.20 |
| Seven directives and a spring                     |         120.49 |      35.46 |        68.29 |    22.12 |      19.54 |         24.30 |
| One directive, `MOVEMENT_DIRECTIVES` in `imports` |         111.44 |      32.11 |        35.90 |    12.17 |      10.91 |         13.40 |

The value rows include the Angular signal code the baseline does not need. `fesm2022` itself is about
260 kB unminified; neither that nor the npm unpacked size is what an application downloads.

## Accessibility trees

26 kinds of host, each compared with the same element without `moveText`, with motion, with the kill
switch and under reduced motion, before and after a replay: 156 comparisons per browser. REGISTRY 1.8.0:
96 differences in Chromium and Firefox together. This branch: 0 (`a11y-move-text.json`).

These are the browsers' trees read through Playwright's ARIA snapshot. No screen reader was run, and
nothing here claims WCAG conformance. Known difference, not in the list: `role="status"` gets an
`aria-label` (existing contract with its own test).

## Runs

| Command                                                                      | Result                                                                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm test:coverage`                                                         | 859 passed (55 files); 94 % statements. Baseline: 774 passed (54 files)                         |
| `pnpm test:site` · `pnpm test:scripts` · `pnpm migrate:test` · MCP tests     | 43 · 145 · 19 · 31 passed                                                                       |
| `pnpm lint` · `format:check` · `docs:verify` · `contracts:check` · API check | passed; the API snapshot differs in JSDoc only                                                  |
| `pnpm build:prod`                                                            | 130 pages checked, 0 problems                                                                   |
| `pnpm e2e:static` (Chromium, Firefox)                                        | 91 passed                                                                                       |
| `playwright test` (Chromium, Firefox, 2 workers)                             | 393 passed, 2 skipped (existing)                                                                |
| `validate:consumer` 21, 22                                                   | passed: 9 complete README examples, 28 README templates, strict bare attributes                 |
| `validate:consumer:runtime` 21, 22                                           | 54 of 54 checks on each, including hydration with 0 skipped components and 10 route round trips |
| `perf/lifecycle.mjs --assert` Chromium, Firefox                              | passed (`lifecycle-*.json`)                                                                     |

An earlier run with 3 workers failed one test, `hero-flow` "bounded field": a click waited 30 s for a
button to stop moving while software WebGL competed with the other workers. Alone it passes 2 of 2 here
and 2 of 2 on unmodified `main`.

The API check must follow a cold build (`CI=1`): with a warm cache TypeScript may print union members in
another order.

## Not verified here

| Area                                  | Attempted                                             | Needed                                                        |
| ------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------- |
| WebKit                                | Launch fails: system libraries missing on this Fedora | CI jobs `e2e-browsers` and `runtime-lifecycle`                |
| VoiceOver, NVDA, TalkBack             | Not available                                         | The manual script in `../1.9/README.md`                       |
| Physical iOS and Android, real Safari | Not available                                         | Same                                                          |
| A real background tab                 | Playwright keeps pages visible                        | Manual check; frame suspension is emulated in `lifecycle.mjs` |
| Packed runtime in Firefox and WebKit  | The harness is Chromium only                          | The site suites cover those engines from source               |
