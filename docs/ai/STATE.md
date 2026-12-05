# STATE — Current Project Status

> **Living document.** Whoever finishes a task MUST update this file (see "How to update" at the bottom).
> Paste-friendly: this file is designed to be loaded at the start of every AI session.

**Last updated:** 2026-12-04

## Dependency batch (2026-12-05), branch `chore/deps-batch`

- Dependabot #90, #92–94, #117, #119, #122–124 applied in one PR (Angular 22.3, tooling, Playwright 1.65, Actions).
- ng-packagr 22.3 stopped emitting non-exported declarations, so `api-report.txt` shrank; no export changed.
- **Analog 3.x (#102) is blocked:** `@doqs/analog` 0.11.0 peers on `@analogjs/content@^2.9.0`, and under 3.0.1
  the prerender emits no HTML (`doq-search` finds no `index.html`). Retry when Doqs supports Analog 3.

## Current — Spec 025 (scoped motion orchestration, target 1.7.0), branch `feat/1.7-scoped-motion-orchestration`

Spec: `docs/ai/specs/025-1.7-scoped-motion-orchestration.md`; evidence: `docs/v2/evidence/1.8/`
(evidence directories count milestones, not releases). Experimental `injectMotionScope()`.
Not published; release steps in `docs/RELEASING.md`.

Gotchas:

- WebKit `commitStyles()` can write the start keyframe; see `base-player.ts` before touching commits.
- The demo and the packed consumer compile `src/docs-snippets/orchestration.ts`; keep it self-contained.
- A narrow esbuild bundle of the FESM does not measure real app size; use it for deltas only.

## Previous — Spec 024 (1.7 production reliability), branch `fix/1.7-production-reliability`

Spec: `docs/ai/specs/024-1.7-production-reliability.md`; evidence: `docs/v2/evidence/1.7/`.
**npm `latest` is still 1.2.0** and MCP `latest` 0.1.0: nothing was published. Publication needs the
maintainer steps in `docs/RELEASING.md` (the `npm-publish` environment does not exist).

Gotchas:

- release-please-action outputs for a non-root package are prefixed with its path.
- A GitHub job without a status function is skipped when **any** ancestor was skipped.
- Transform values go through `engines/css-value.ts`; never `Number()` a keyframe value.
- `<h2 moveText>` (bare attribute) does not type-check under `strictTemplates`; write the preset.
- Playwright actions that wait for stability never finish on a running marquee.
  **Library source version:** `1.3.0`. Registry audit for spec 019 found npm latest `1.2.0` and
  GitHub `v1.3.0` still draft. No publication was attempted; maintainers own release recovery.
  `angular-movement-mcp` is separate from this site-only milestone.
  **WebKit touch e2e:** Playwright's Linux WebKit (CI) _does_ send a touch `pointerdown` for `tap()`
  (the 1.2.0 guard assumed it sent none and never fired), but not reliably the matching
  `pointerup`/`pointercancel`. `e2e/touch.spec.ts` now records the full touch pointer sequence, asserts
  the press only when both press and release arrived, and polls for the committed `scale: 1` rather
  than reading it once. macOS WebKit sends everything, so a local run cannot reproduce CI.
  **Angular peer range:** `^21.2.0 || ^22.0.0` (`@angular/core`, `@angular/common`)
  **Branch state:** site milestone on `feat/site-demo-workbench-ci`, PR #89, based on `ad1d3ef`.
  **Roadmap phase:** **1.0.0 is out**, and 1.1.0 has since shipped on top of it (spec 013). Spec 009
  made the API-freeze decisions (see `docs/ai/specs/009-10-api-freeze-decision.md`). **Recurring
  gotcha, now resolved twice:** both the `v1.0.0` and `v1.1.0`/`mcp-v0.1.0` release tags were created
  locally (version bumped, `CHANGELOG.md` rolled, commit made) well before they were actually pushed
  — `package.json`/`CHANGELOG.md` briefly disagreed with what was live on npm each time. If a future
  session sees that mismatch again, check for an unpushed local tag before assuming the version is
  just stale or the release failed.

## Done (pending release) — Spec 023 (presence exit reads `moveDisabled` at leave; one-shot warning)

Branch `fix/presence-exit-disabled`. Spec: `docs/ai/specs/023-presence-exit-disabled-and-one-shot-warning.md`.

- **Fixed:** a leave read `moveDisabled` as it was at entrance, so `[moveDisabled]="!changed()"`
  (skip the hydrated entrance) also killed the exit. Leaves now read inputs at leave time.
- **Added (dev only):** warning when a one-shot entrance input changes after playing.
- **Gotcha:** `*movePresence` / `*movePresenceFor` call `playLeave()` from their effect, _before_ the
  leaving view's bindings refresh in that pass. Any `playLeave()` that reads inputs must go through
  `afterLeaveBindings()` (one microtask) and guard with a leave token; tests must `await` a microtask
  after triggering a removal before asserting on the exit player.
- **Release state found:** v1.3.0–v1.6.0 GitHub releases are drafts and the publish jobs were
  skipped; the 1.6.0 Release PR did not roll `Unreleased` (fixed by hand into `[1.6.0]`).
  Maintainer-owned; not touched.

## Released in 1.6.0 — Spec 022 (unrendered commit safety, lift/press defaults)

Branch `fix/commit-styles-unrendered-and-interaction-defaults`. Spec:
`docs/ai/specs/022-unrendered-commit-and-interaction-defaults.md`.

- **Fixed:** `commitStyles()` on an unrendered target (`display: none`) threw and left `finished`
  pending; the end keyframe is now written inline and the finish path runs in a `finally`.
- **Changed:** `moveWhileHover` / `moveWhileTap` default to `lift` / `press` (not required) so they
  compose through `hostDirectives`.
- **Gotcha:** every engine (Chromium, Firefox, WebKit) throws `InvalidStateError` from
  `commitStyles()` on an unrendered target. Any new code that commits styles must go through
  `commitFinalState()` in `engines/base-player.ts`.

## In progress — Spec 021 (1.6 layout motion and shared-element reliability)

Branch `feat/1.6-layout-motion-reliability`, based on `ed9bacb`. Spec: `docs/ai/specs/021-1.6-layout-motion.md`;
evidence: `docs/v2/evidence/1.6/` (README + `contracts.json`; `pnpm contracts:check` reads the newest
version directory, 1.5 is kept as history). Architecture: "Layout geometry and shared elements".

- **Fixed (all reproduced in a real browser first):** layout change during a FLIP lost/jumped;
  scroll read as movement; nested hosts re-animating; own transform baked into snapshots; leaked
  `transform-origin`; shared registry retaining DOM / no scope / no cap; reduced motion read once.
- **Added:** `moveLayoutScope` (experimental input). No other API change.
- **Gotcha:** `getAnimations()` on the page includes CSS transitions (Tailwind `transition-*`); layout
  tests must filter `CSSTransition`/`CSSAnimation`.
- **Gotcha:** a cancelled animation's `cancel` event fires asynchronously — `getAnimations()` is empty
  a frame before `finished` settles and the origin is restored; poll the residue, do not read once.
- **Gotcha:** Playwright round-trips are the flake source under 3-engine parallel runs; do loops of
  clicks inside one `page.evaluate`.
- **Not covered (recorded, not claimed):** RTL, sticky/fixed ancestors, CSS zoom, Linux WebKit, real
  Safari, physical devices, CSS-only size changes (no ResizeObserver by design).
- **Release:** v1.5.0 Release PR (#99) and the v1.3.0/v1.4.0 draft releases were still unresolved at
  start; npm `latest` is 1.2.0. 1.6 is not publishable until those are. Do not bump versions here.

## Done (pending release) — Spec 020 (1.5 reliability and contract gate)

Branch `fix/1.5-reliability-contract-gate`, based on `ce9b03d`. Spec: `docs/ai/specs/020-1.5-reliability-contract-gate.md`;
evidence: `docs/v2/evidence/1.5/` (README + `contracts.json`, checked by `pnpm contracts:check`).

- **Fixed:** repeated `moveDrag` drift (displacement counted twice), jump when pressing during a
  release, and the composer emitting a constant `transform` in opacity-only animations (which pinned
  `transform` over the release spring). See "Drag displacement is stored once" in `ARCHITECTURE.md`.
- **Gotcha:** an animation's `transform` keyframe is a _claim of ownership_ for its whole life. Only
  emit it when the animation has a transform channel.
- **Gotcha:** Playwright WebKit drops all but one `pointermove` of a diagonal, axis-locked drag from
  the 2nd drag on (a document-level capture listener sees one too; pre-fix code identical). Library is
  not at fault; `drag-repeat.spec.ts` uses a horizontal path on WebKit for that scenario.
- **Gotcha:** never stash/switch source while a Playwright run is using the Vite dev server — Vite
  caches the half-reverted module graph and the whole run fails with 500s.
- **Release:** version is grouped as 1.5.0 via a `Release-As: 1.5.0` commit footer (docs/RELEASING.md);
  the previously planned Router / View Transitions work is deferred to a later minor.
- **Not covered (recorded as NOT_TESTED, not claimed):** repeated/interruption/cleanup contracts for
  scroll, parallax, smooth-scroll, in-view, text, stagger, loop, target, trigger, enter, leave, focus;
  `repeat-contract.spec.ts` on Firefox/WebKit; any performance measurement; physical devices.

## Done — CI parallelisation and website SEO (follow-up to spec 019, site/tooling only)

- `ci.yml` is parallel: `static`, `unit`, `library`, `site-build` (uploads `dist/analog/public`),
  `e2e` (Chromium, `--shard=N/3`, still one worker per runner), `e2e-browsers` (firefox, webkit),
  `e2e-static` (downloads the build), `consumer-validation` / `consumer-runtime` per Angular major
  (`versions` reads the peer range and the lockfile's Playwright version), `workflow-lint`;
  `pr-title` is its own workflow so editing a title re-runs it. **The three e2e jobs run in
  `mcr.microsoft.com/playwright:v<lockfile version>-noble` (`--user 1001`)**: `apt` on the runner
  stalled single jobs for 10–20 minutes (mirror at ~45 kB/s). `consumer-runtime` stays on the
  runner and downloads Chromium without OS packages. **`build-and-test` is now an
  aggregator job that keeps the old required-check name** — do not rename it, and add every new job
  to its `needs`. Shared setup lives in `.github/actions/setup` and `.github/actions/setup-playwright`
  (browser download cached per Playwright version; `os-deps` input).
  `scripts/release/workflow.test.mjs` checks SHA pins inside those composite actions too.
- Baseline before the split (run 40347766692): build-and-test 9m42s, e2e alone 6m49s;
  consumer-runtime 11m, of which 9m51s was `playwright install --with-deps chromium`.
- **SEO gotcha:** Doqs sets title/description after its Markdown loads. Anything derived from them
  must run at `BEFORE_APP_SERIALIZED` (server, `app.config.server.ts`) or after `whenStable()`
  (browser) — `SeoService` does both. Before this, every docs page's `og:title` was the site default.
- `finalize-site.mjs` now also writes `llms.txt` from the built HTML heads. `public/_headers` sets
  security headers and `immutable` on `/assets/*`; `wrangler pages dev` applies it, so e2e-static
  tests it. No CSP yet (inline theme bootstrap script).
- In this sandbox the two e2e-static hydration tests ("deep link…", "event replay") fail on `main`
  too: external fonts are unreachable through the proxy. Not a regression.

## In progress — Spec 019 (website workbench and CI)

Branch `feat/site-demo-workbench-ci`, based on `ad1d3ef` (current origin/main at bootstrap).
Evidence and visual diagnosis: `docs/ai/evidence/019/README.md`.

- All 23 demo routes now compose `DemoWorkbench`, directly or through `DemoContainer`. Desktop uses
  a 224px independently scrolling sidebar and a viewport-height stage/controls/source grid; below
  1024px it switches to grouped native selection and document scrolling. Source tabs retain the
  existing safe CodeBlock tokenizer and clipboard announcements.
- The smooth-scroll demo now initializes **only its preview container** via `moveSmoothScroll`;
  keyboard tests target that region. Native page scrolling elsewhere remains unchanged.
- Release preparation uses main's locked Prettier and configuration to normalize the Release PR
  manifest, committing it with the changelog only when changed. The regression test invokes the
  actual release-please updater, preserves versions and proves idempotence.
- `app-root[data-hydrated="true"]` marks the first completed browser render after Angular stability. E2E must wait for this,
  since the `ng` debug global appears before controls finish hydrating. Source examples are compiled
  against the public API by `e2e/workbench-source.spec.ts`.
- Release audit: source package is **1.3.0**, GitHub `v1.3.0` is still **draft**, npm latest is **1.2.0**.
  No publication/recovery was triggered. Source badges explicitly say “source”. Historical release
  status below predates this audit; use the registry, not package.json, to infer publication.
- The hero is a full-viewport, centred landing. Its lazy native WebGL field is now **ghost fibres**
  (user pick, reactbits.dev "Ghost Fibers" as the reference, after the curl-noise sphere read as
  noise): three layered ribbons of 18 dotted strands each, travelling sine waves that twist edge-on
  into bright folds, with a depth of field (circle of confusion ∝ distance from focus, alpha ∝
  1/size² so bokeh stays dim). Closed-form sines, no noise: 60,000 desktop / 24,000 compact points
  at up to 60 draws/s, additive in dark, violet premultiplied ink in light (gain 0.5). The cursor
  is a **lens** (`uCursor`, `uPull`): fibres near it part, pull into focus and brighten; it fades in
  on movement and out ~1.2s after rest/leave, and is off under reduced motion. Ribbons **unfurl**
  left→right over 2.4s (`uIntro`, 1 when reduced). Smoothing is frame-rate independent
  (`1 - exp(-rate·dt)`); `draw()` takes a `HeroFlowFrame`. Backing ≤1600×1000,
  no dependency. The copy fades on scroll via `moveScroll`. No scroll-cue icon.
- **Palette "aubergine & ember"** (2026-10-26, user asked for something less generic than indigo
  on blue-black): neutrals tinted hue 300 (dark) / warm paper hue 85 (light), iris accent hue
  ~292, and one warm `--color-ember` (hue ~50) used sparingly — the hero word gradient, fibre
  highlights, code attributes, the logo's leading chevron (favicon.svg + inline SVGs). Mix accent
  with neutrals **`in oklab`, never `in oklch`**: hue interpolation from 292 to 85 passes through
  red and turns borders pink. Raster icons (`apple-touch-icon.png`, `og-image.png`) still carry the
  old indigo.
- Docs type: Doqs 0.11 puts the sidebar group's eyebrow style on the container, so page links
  inherited uppercase/750/tracking; `src/styles.css` resets `.doq-nav-group .doq-nav-link`. Geist
  500/600 are now loaded. The sticky-TOC fix exists only on Doqs `main` (unpublished; npm latest
  0.11.0) — bump `@doqs/analog` when it ships. Both logged in `docs/integrations/doqs-feedback.md`.
- Hero frame cap is 1000/62 ms with **no remainder carry** (the carried remainder let a jittery
  clock exceed the cap); the e2e cadence bound is 70 (same ~12% slack the old 24→27 had).
- **Docs (host side, Doqs 0.11):** from 1280px `.doq-article` is a two-column grid and the TOC is
  sticky in its own column (angular.dev-style rail, active marker) — mirrors the unpublished Doqs
  fix; delete the block in `src/styles.css` when `@doqs/analog` ships it. Sidebar sticks below the
  fixed navbar. `DocPageFooter` (`documentAfterContent` slot) links "Edit this page" to
  `src/authoring/docs/<slug>.md`, or the library source for `/docs/reference/*`, plus a prefilled
  issue. Directive/function JSDoc now leads with a summary (API index used to repeat the stability
  sentence); `api-report.txt` regenerated (comments only).
- Live-code section: the code column stretches to the controls' height (`flex-1` on the block).
- Landing sections, in order: hero → `app-capabilities` (directive **marquee** on `moveLoop`, two
  runs slid by -50%; wrapped list under reduced motion) → `app-state-demo` (task showcase) →
  `app-explore` (**scroll story**: tall steps beside a sticky Volt-tabs window; the active step comes
  from an IntersectionObserver, tab clicks scroll the step into view; the rail reads
  `moveScroll`'s exported `progress` because measuring a scaled element breaks the offsets) →
  `app-features` (**carousel**, track slid by `[moveAnimation]` x, active card inverted) →
  live-code → use-cases (**bento**: each tile has a miniature driven by one hover/focus signal through
  `[moveAnimation]`; `SpotlightDirective` glow) → choose-tool (spotlight + lift, featured column
  with a `@property`-animated conic border) →
  `app-home-templates` → paths → FAQ → install. Do not dim inactive story steps with opacity: axe
  fails colour contrast.
- **Templates left the navbar** (now Docs · API · Demos + version, theme, GitHub); exactly one link
  is `aria-current` (Docs excludes `/docs/reference`). Active = accent text + underline (`.nav-link`);
  hover is neutral because Volt's ghost hover is `bg-accent`, which hid accent text.
- SVG `pathLength` via `[moveAnimation]`: do not set the `pathLength` attribute on the path; the
  engine measures `getTotalLength()` and the attribute rescales dash units. `/templates` itself is unchanged.
- `e2e-static` "event replay" (theme click before hydration) is intermittent on `main` too (2/8
  locally); "deep link hydrates without errors" fails only in sandboxes that block Google Fonts.
- Local tooling gotcha: the container's Node 22.22.0 is below the Angular CLI minimum (22.22.3), and
  the repo's Playwright expects chromium build 1208 while `/opt/pw-browsers` ships 1243. Run with a
  Node 24 on PATH and `PLAYWRIGHT_BROWSERS_PATH` pointing at symlinks named `*-1208` → `*-1243`.
- Final verification and PR delivery are underway; see spec 019 for acceptance tracking.

## Done — Spec 018 (Website 2.0: Doqs docs, dedicated demos, new product page) — site only

Branch `feat/website-doqs-adoption`, one PR, **no library change** (no API, version, tag, MCP or npm action). Spec:
`docs/ai/specs/018-website-doqs-adoption.md`; Doqs findings: `docs/integrations/doqs-feedback.md`; localization note:
`docs/integrations/doqs-i18n-follow-up.md`.

- **`/docs` is Doqs 0.11.0** (`@doqs/analog`, exact pin). Edit **`src/authoring/docs/**/*.md`**; `src/content/docs/**` is
  generated and committed (`pnpm docs:sync` = `doq-api generate` + `doq content generate`). Examples come from
  **compiled snippets** (`src/docs-snippets`, `pnpm docs:snippets` = `ngc` strict templates against the real library under its
  published name) via `::source`. `pnpm docs:verify` (snippets, API-reference + content staleness, docs drift incl. internal
  links, `doq doctor`) runs in CI; the release workflow runs the same pieces with `docs:check` kept literal for its test.
- **Old docs infrastructure is gone:** `pages/docs/*`, the docs layout, `docs-nav`, quick-find, pager, heading anchors, the
  hand-written API reference/stability table, `PageHeader`, the home presets showcase. `CodeBlock`/`DemoContainer`/`InstallCommand`
  stay (home + `/demos`). `directive-reference.ts` stays (MCP snapshot + `/api/directives`).
- **URLs:** all 11 previous `/docs/*` URLs kept; `/docs` is now the Doqs index (was the introduction); `/docs/reference` is the
  generated API index with one page per public symbol below it; seven new guides under `/docs/guides/*`.
- **Doqs is scoped to a lazy route** in `app.config.ts` (entry chunk 20 kB gz baseline → 133 kB with Doqs global → 24 kB lazy).
  The matcher consumes no segments, so Doqs keeps full `/docs/...` paths. Do not add `withEnabledBlockingInitialNavigation()`
  (Angular raises NG05001 next to hydration — tried).
- **Static deploy facts (found, not derivable from code):** production used to prerender only `/`; every other URL worked through
  Cloudflare Pages' SPA fallback and unknown URLs answered 200. Now every route is prerendered flat (`docs/x.html`, via
  `nitro.prerender.autoSubfolderIndex: false`, so the canonical slash-less URL is served directly instead of a 308 to `/x/`), a
  real `404.html` exists (Pages answers 404), `scripts/finalize-site.mjs` writes `sitemap.xml` from the produced HTML and
  `doq-search index` builds Pagefind. `vite.config.ts` lists host routes in `src/site-routes.ts` (demos derived from the pages
  folder) + `doqPrerenderRoutes`. Dev server needs `optimizeDeps.include: ['@analogjs/content > front-matter']`.
- **Tests:** `e2e/` (dev server) docs/home/demos/site-experience rewritten for Doqs; **`e2e-static/` + `playwright.static.config.ts`**
  test the built output through `wrangler pages dev` (status codes, 404, sitemap, canonical/h1/main on all 118 pages, Pagefind,
  deep-link refresh, event replay of host controls, five widths, Chromium/Firefox/WebKit). Unit: `demo-links.spec.ts` (every
  demo has links; every linked doc/API page exists), `seo.service.spec.ts`, `scripts/finalize-site.test.mjs`.
- **Known behaviours:** Doqs controls do not replay a click that lands before hydration (host controls do) — e2e waits for
  `networkidle` on docs pages; a few pre-existing timing e2e (firefox hover, drag, `animate demo`) flake under parallel load and
  pass on retry/`CI=1`.
- **Performance (Lighthouse 12, mobile, median of 3, same Cloudflare-Pages emulation, base `4e71e2f` vs this branch):** home 95/95
  (LCP 2.17→2.52 s, 226→238 KiB), `/demos/enter` 95/95; `/docs/get-started` 96 (the baseline URL served the home shell, so it has no
  like-for-like figure). Preloading Geist 400/700 fixed a 3.8 s LCP caused by a late font swap on docs text. The earlier headline
  (68 / LCP 5.4 s) was the un-prerendered node-server build and is not comparable.
- `SmoothScrollService` is not enabled globally; native scrolling everywhere.
- **Landing rework (same PR):** the home page, navbar, footer and install command use **Volt UI atoms only** (`volt-button`/`a voltButton`,
  card, badge, tabs, accordion, toggle-group, slider, native select, checkbox, separator). Hero entrance and orbs are CSS
  (`.landing-*` in `styles.css`, off under reduced motion); sections reveal with `moveInView`/`moveStagger`; a `moveScroll` progress bar
  and `moveParallax` orbs dogfood the library. **Tailwind skips node_modules**: `@source '../node_modules/@voltui/components/fesm2022'`
  generates Volt's state classes; `--color-primary` is the solid accent with white foreground. Avoid horizontal reveals
  (`fade-left/right`) on landing sections (transient overflow on mobile). Volt keeps inactive tab panels hidden in the DOM, so
  create only the active example (see `docs/integrations/library-findings.md`: `commitStyles` on a hidden host throws).
  Volt buttons take `[aria-label]`/`[aria-expanded]` (aliases), `class="text-accent"` on link variants for dark-theme contrast.
  `/demos` and `/docs` still use hand-written controls (demo rework planned).

## Done — Spec 017 (automated release pipeline) — setup PR, nothing published

Branch `chore/automated-release-pipeline`. **Library releases are no longer manual**: no `pnpm release`,
no hand-made `v*` tags, no `lib:publish`, no `NPM_TOKEN` for `angular-movement` (all removed). Contract and
recovery live in `docs/RELEASING.md`; decisions in `docs/ai/specs/017-automated-release-pipeline.md`.

- Flow: push to `main` → release-please (pinned action v5.0.0 = release-please 17.6.0) opens/updates one
  `chore(release): angular-movement vX.Y.Z` PR → merging it tags `vX.Y.Z` + opens a **draft** release →
  the same run gates (lint, format, docs, all tests, builds, api/pack, e2e, consumer + runtime on
  Angular 21/22) → `publish` (only job with `id-token`, npm OIDC, tarball SHA-256-verified) → `finalize`
  verifies npm (version, dist-tag, provenance) and un-drafts the GitHub Release.
- **Gotchas found while building it (not derivable from code):** release-please rejects
  `changelog-path: ../../CHANGELOG.md` (`illegal pathing characters`), so the config uses
  `skip-changelog` and `scripts/release/changelog.mjs` writes the root CHANGELOG section on the Release PR
  branch, folding `## Unreleased` notes in. A root package path was rejected because `exclude-paths`
  only matches directories. `GITHUB_TOKEN` events never start workflows, so there is no tag-triggered
  release workflow and Release PRs get no CI of their own unless the optional GitHub App is configured
  (`RELEASE_APP_ID` variable + `RELEASE_APP_PRIVATE_KEY` secret). Squash merges use the PR title, so
  `ci.yml` has a `pr-title` commitlint job.
- **Pending maintainer actions (unverified from the repo):** allow Actions to create PRs (currently off),
  create the `npm-publish` environment, register the npm trusted publisher (workflow `release.yml`,
  environment `npm-publish`), then revoke `NPM_TOKEN`. Until then `publish` fails with setup
  instructions and publishes nothing. The first Release PR (**1.3.0**, from the real `v1.2.0` baseline)
  appears on the first push to `main` after this PR merges — it needs the Actions PR permission.
- `angular-movement-mcp` is untouched and still manual (`mcp-vX.Y.Z`); `release-mcp.yml` was hardened
  (tag must be on main, verify/publish split) and gained an opt-in `MCP_NPM_AUTH=oidc` mode.
  `mcp-v0.2.0` is still unpushed.
- Release tests: `pnpm test:scripts` (includes `scripts/release/*.test.mjs`; simulation runs the real
  release-please engine on fixture commits). `actionlint` runs in CI (`workflow-lint`).
- `deploy-cloudflare.yml`: commit message/PR title/branch name now go through `env` (they were interpolated
  into a script in a job holding Cloudflare secrets).

## Done — Spec 016 (1.3 Adoption, DX & Website) — implemented, not yet released

Branch `feat/1.3-adoption-dx-site`; one PR. **No public API change** (`api:check` unchanged); one
internal fix: `moveLayout` now cleans up (render suppression, transform-origin) when its FLIP is
**cancelled**, not only when it finishes naturally (it used to leave the host unmeasurable).

- Site: new homepage (hero showcase from stable APIs only, mounted via `@defer (on idle)`), honest
  positioning vs CSS / native `animate.enter|leave`, use-case grid; docs nav is one model
  (`src/app/shared/docs-nav.ts`) driving sidebar, quick find and prev/next; heading anchors
  (`HeadingAnchors` directive); four new pages (`choose-a-tool`, `api-selection`, `migration`,
  `accessibility`). Existing URLs unchanged.
- `CodeBlock` takes **plain source** and tokenizes it (`shared/utils/highlight.ts`) — never pass HTML to
  it, never reintroduce `innerHTML`/`bypassSecurityTrustHtml`. Copy goes through
  `shared/utils/clipboard.ts` (async API → textarea fallback, never throws).
- **Tailwind Typography is not installed.** `prose` classes do nothing; docs article text is styled by
  `.docs-prose` in `src/styles.css` (zero-specificity `:where` rules).
- Filled buttons with white text use `bg-accent-solid` (the plain accent fails 4.5:1 in dark). `dark:`
  utilities follow `data-theme` (custom variant), not the OS preference. `index.html` now sets
  `data-theme` for both themes.
- `projects/movement-migrate`: read-only assessment (TS compiler API + `@angular/compiler`). Private,
  unpublished, no CLI advertised. Build/test with `pnpm migrate:build` / `pnpm migrate:test`; its tsconfig
  reads `@types/node` from `node_modules/.pnpm/node_modules/@types` (not a direct dependency).
- `pnpm validate:consumer:runtime` executes the packed tarball (prerender, hydrate, Chromium) per
  Angular major; evidence in `docs/v2/VALIDATION.md` and `docs/v2/evidence/1.3/`.
- **npm `edgesOut` crash:** npm 10 crashes resolving the Angular 21.2 toolchain graph (reproducible
  without our package); `scripts/lib/install-with-peer-check.mjs` retries with `--legacy-peer-deps` and
  checks our peers itself. This had been failing `validate:consumer` on every PR since mid-October.
- **Local port gotcha:** another app can own `5173`; Playwright's `reuseExistingServer` would then test
  the wrong app. Run e2e with `E2E_PORT=<free port> pnpm e2e`.
- `SmoothScrollService` is no longer initialised app-wide (it kept a 60/s idle rAF loop on every page);
  only `/demos/smooth-scroll` calls `init()`/`destroy()`.
- **Deferred, documented limitations (not fixed — 1.4 ownership):** the active-player registry still
  tracks only the _latest_ engine player per element, so a drag/`MoveAnimator.set()` cancels that one
  only; earlier concurrent players on the same element (e.g. hover + tap) keep running and may commit
  stale styles. Independent property channels still layer correctly (e2e composition suite).
- Dependency PRs #76/#80/#81/#82/#84 were folded into the 1.3 PR (repo toolchain on Angular 22.2, Vite 8,
  Vitest 5, Analog 2.9; **TypeScript stays 6.0** — 7.0 breaks ng-packagr/typescript-eslint). Angular 22
  makes components OnPush by default: tests must not mutate plain fields (see move-stagger spec). The
  "two reviewed real migration apps (one SSR)" gate from docs/v2/plans/1.3 is **unverified** — needs
  maintainer-selected checkouts.

## Done — Agentyx harness (tooling only)

`@agentyx/cli` (devDependency) manages generic skills/MCP/hooks for Codex, Claude Code and Kimi via
`.agentyx.json` + `.agentyx.lock.json`. Do not hand-edit Agentyx-owned files (the 43 generic skills in
`.agents/skills` / `.claude/skills`, `.kimi-code/mcp.json`, the context7/playwright/codebase-memory
MCP entries); change `.agentyx.json` and run `npx agentyx install`. Repo skills (`spec`, `verify`,
`release`, `new-directive`), hooks and `docs/ai/` stay authoritative for project rules.
`codebase-memory-mcp` must be installed locally for that MCP to start. Chrome DevTools MCP is
deliberately not enabled (`npx agentyx install --enable chrome-devtools` for one-off perf/a11y runs).

## Done — Spec 015 (1.3–2.0 strategic planning; documentation only)

Created [docs/v2](../v2/README.md): current-state audit, serious SDD, migration/validation/decision
documents and eight future plans. Preserves all seven 1.x minors; 2.0 requires useful unavoidable
breaking changes and evidence, not a scheduled version bump. No feature implementation, API/version
changes or publishing. Historical specs/release wording remain intact; docs/v2/AUDIT.md records drift.

Actual surface at `1464331`: 73 named exports, 62 stable and 11 experimental; 21 directives split
16/5; 31 preset choices (30 animations plus `none`). Layout/drag/smooth-scroll/target/trigger remain
experimental, together with SmoothScrollService, the experimental aggregate and four drag types.
The current registry tracks only the latest player, not every concurrent writer. Layout cancellation
cleanup and transform-space risks need focused reproduction before changes; they were source findings,
not browser-tested bugs in this planning task. Preserve independent property layering in 1.x.

The existing consumer script proves tarball install/AOT on two majors, not real-app runtime or packed
SSR/hydration. Spec 014's eight-app static audit is historical, not fresh 1.2 validation. Future gates
require real consumers, physical touch, measured frame/heap behavior and explicit experimental decisions.
**Next implementation milestone: 1.3 Adoption & Migration**, under a separate implementation spec;
group cancellation/ownership groundwork starts in 1.4, layout contracts mature in 1.6.
Docs-only verification: formatting, local links/required sections, public-surface/source review and
`git diff --check` passed; fresh `docs:check` passed in the read-only audit. Runtime/browser/device
suites were not rerun or certified; verification details are in spec 015.

## What is DONE and stable

- 21 directives exported via `MOVEMENT_DIRECTIVES` (see `docs/ai/ARCHITECTURE.md`).
- Two animation engines (`WaapiPlayer`, `SpringPlayer`) behind `AnimationEngine` (internal —
  `MoveAnimator` is the only exported imperative entry point).
- 29 named presets, signals-native motion helpers (`moveValue`, `moveTransform`,
  `moveSpringValue`), presence orchestration (`*movePresence`, `*movePresenceFor` for keyed
  lists), variant orchestration (`staggerChildren`/`delayChildren`/`when`), shared layout
  (`moveLayoutId`), repeat controls, per-property transitions/easing, `moveWhileDrag`.
  Full history lives in `CHANGELOG.md`, not here.
- `pnpm validate:consumer` compiles the packed tarball inside a real Angular app per supported
  major, in CI and before every publish — the only check that exercises the real npm package
  rather than the demo site's Vite source alias.
- Unit tests (Vitest) colocated with every library source file, plus three cross-cutting contract
  specs (`reduced-motion.spec.ts`, `teardown.spec.ts`, `ssr.spec.ts`); Playwright e2e for demo
  routes. `pnpm docs:check` (CI) fails the build if a selector/input renames without updating
  `src/app/shared/api/directive-reference.ts`.

## Done — Spec 008 (0.9 API convergence / hardening) — released as 0.9.0

Public API audit (2 accidental exports removed), `moveSpringValue` DX + reduced-motion fix, 3
`disabled: false` hardcode bugs fixed, `MoveTextDirective` teardown race fixed, `SmoothScrollService`
dev warning, docs resync. Full detail in `docs/ai/specs/008-09-api-convergence-hardening.md` and
`CHANGELOG.md`.

## Done — Spec 009 (1.0 API freeze decision, implemented, not yet released)

See `docs/ai/specs/009-10-api-freeze-decision.md` for the full audit and decision table. Decisions
only — no feature work, no redesign:

- Every 0.9 stable-candidate promoted to stable (`[moveAnimation]`, `*movePresenceFor`,
  `moveVariants`, `moveText`, `moveLoop`, `MoveAnimator`, `moveValue`, `moveTransform`,
  `moveSpringValue`), plus 5 icon-helper presets found via the same source audit. "Stable
  candidate" is now empty in the taxonomy (kept for future new APIs).
- `MoveVariantsDirective` gained the `@stability` tag it was missing; `moveActiveVariant` is now
  `@deprecated` (permanent alias, not removed).
- Experimental-vs-`1.x`-SemVer policy decided explicitly (Option A: no secondary
  `angular-movement/experimental` entry point; experimental exports may break in any `1.x` minor,
  documented in both READMEs and ARCHITECTURE.md).
- New CI guard: `pnpm run api:check` diffs the ng-packagr type rollup against a committed snapshot
  (`projects/movement/api-report.txt`) — catches accidental barrel changes in review. Wired into
  **both** `ci.yml` and `release.yml` (a tag can point at a commit that never went through PR CI).
- `validation/consumer` extended to type-check every newly-stable API against the shipped `.d.ts`:
  `moveTransform`'s string/unit overload, the icon helpers, `MOVE_PRESETS`, `MoveTransitionConfig`,
  the repeat inputs, `moveSpringValue`'s auto-inferred injector, and the option/config types as
  nameable types. It previously covered none of these.
- 5 new adversarial-state-transition tests added (destroyed `moveSpringValue` owner, nested
  variant inheritance, rapid variant A→B→C, nested `*movePresenceFor` teardown, repeated
  `moveLoop` cancellation, `MoveAnimationDirective.cancelLeave()`) — none surfaced a real bug.
- Full verification gate green: 491 unit tests, lint, build, format, `docs:check`, `pack:check`,
  `api:check` (manually confirmed it fails on a deliberate drift, then passes clean),
  `validate:consumer` (Angular 21 + 22), e2e 47/47.

## Done — Spec 010 (demo site decomposition, UI lib bump, drag fix, test coverage)

Site-only maintenance pass, not on the library's road-to-1.0 track — see
`docs/ai/specs/010-site-decomposition-and-hardening.md`.

- Docs sidebar (`docs.page.ts`) no longer links straight to `/demos/*` — it only contains genuine
  doc pages; those 6 topics stay reachable from `/demos`.
- `@voltui/components` → `1.0.1`, `lumen-icons` → `0.2.0` (only consumer: `templates.page.ts`).
  `templates.page.ts` (410 lines) decomposed into `templates/sections/{hero,feature-grid,steps,cta}`
  - a nested `TemplateLivePreview`, mirroring the existing `home/sections/` pattern.
- Fixed a real bug: `/demos/drag`'s free-axis card could be dragged almost fully out of its preview
  pane with no way back (`[showReplay]="false"` hid the reset button). Now uses the same
  `showDemo` `@if`-toggle replay pattern as every other demo, and also resets on any control change.
- New shared components (`src/app/shared/components/`): `PageHeader`, `DocsFooterNav`,
  `ApiStabilityTable`, `RangeSlider` — each with a `.spec.ts`. Fixed a real content-drift bug while
  extracting `ApiStabilityTable`: `docs/reference.page.ts` still listed several 1.0-promoted APIs
  (`[moveAnimation]`, `moveVariants`, `moveScroll`, `moveParallax`, `moveValue`, `moveTransform`,
  `moveSpringValue`) as "Stable candidate" — stale since spec 009. Both docs pages now render the
  identical, current table.
- `InfoCard`, `CodeBlock` copy-button, and reworking `demos/animate.page.ts` onto `DemoContainer`'s
  `customControls` were scoped in but deferred (lower value / higher risk relative to what shipped)
  — noted as Follow-ups in the spec.
- **Demo site testing infra now exists** (previously zero unit tests under `src/app/`):
  `angular.json` gained a `test` target for the `angular-movement` project (`pnpm test:site`),
  using the `tsconfig.spec.json` that existed unused since scaffolding. `@testing-library/angular` +
  `@testing-library/dom` added as devDependencies, **scoped to `src/app/**`only** — the library
  keeps its mandatory`TestBed`+`vi` pattern (BEST-PRACTICES.md) untouched.
- e2e: added real interaction assertions for the 8 routes that only had a smoke test (`animate`,
  `enter`, `hover`, `icons`, `loop`, `tap`, `target`, `text`) plus a positive (non-reduced-motion)
  assertion for `parallax`. Full suite green (46 passed + the pre-existing flaky-under-parallel-load
  category, unchanged in kind — see gotchas below).

## Done — Spec 011 (light/dark theme, vertex-editor-lite, release sync)

Site-only, same session as spec 010 — see `docs/ai/specs/011-theme-and-code-editor.md`.

- **`main` was behind its own `v1.0.0` tag** (release commit existed only as a pushed tag, never
  merged) — fast-forwarded. Nav badge now correctly reads `v1.0.0`; npm already had it published.
- **Light + dark themes**: `ThemeService` (`src/app/shared/theme.service.ts`), `data-theme` on
  `<html>`, blocking inline script in `index.html` resolves it before first paint (no FOUC, no
  hydration mismatch — it never touches anything Angular hydrates). Dark is still the bare `:root`
  default; light is a new `:root[data-theme='light']` block, same hue angles as dark. Toggle in
  the navbar (lumen-icons sun/moon).
- **`vertex-editor-lite`** (https://github.com/Andersseen/vertex, downloaded straight from the
  GitHub Release into `public/`, loaded via a plain `<script defer>`) replaced every demo's
  hand-highlighted "HTML Output" panel — `DemoContainer` (18 routes) plus the two demos with their
  own separate panel (`animate`, `animation`). Docs prose code blocks (`CodeBlock`) were left alone
  — owner's explicit scope choice; noted as a Follow-up.
- Full verification green: 491 + 11 unit tests, lint, build, format, e2e 47/47 (only the two
  pre-existing parallel-load-flaky tests flagged, confirmed still solid single-worker).

## Done — Spec 013 (post-1.0 hardening pass)

See `docs/ai/specs/013-post-1.0-hardening.md` for the full audit. Not a feature milestone — real
bugs found and fixed, one architectural decision reaffirmed, one additive API split, new
cross-browser and composition e2e coverage.

- Two real bugs fixed: `MoveDragDirective` now preempts any in-flight engine-driven animation on
  `pointerdown` (via new internal `engines/active-player-registry.ts`) instead of racing it, and
  `SmoothScrollService` no longer fights native keyboard scrolling (it now resyncs on a foreign
  `scrollTop` change instead of snapping back toward a stale target).
  `MoveHoverDirective`/`MoveTapDirective`/`MoveFocusDirective` also now cancel their own player
  once a `*movePresence` exit begins, instead of potentially racing the real leave animation.
- `moveTransform()`'s interpolation is now an explicit, ordered list of strategies
  (`VALUE_INTERPOLATORS` in `move-values.ts`) and warns (dev-mode, once per distinct pair) when it
  falls back to a discrete midpoint switch for mismatched units/colors/transform-functions, instead
  of silently snapping. Public signature unchanged.
- `MOVEMENT_STABLE_DIRECTIVES` / `MOVEMENT_EXPERIMENTAL_DIRECTIVES` — new, additive aggregates.
  `MOVEMENT_DIRECTIVES` is now defined as their concatenation (same 21 members); its JSDoc now
  says explicitly that it includes experimental directives.
- Motion Values (`moveSpringValue`) benchmarked at 1/10/50/100 concurrent springs — one
  independent RAF loop per call is acceptable (linear registration growth, no leaks); no shared
  scheduler introduced.
- Secondary `angular-movement/experimental` entry point: re-audited, spec 009's decision
  reaffirmed (still no dependency stable consumers would need isolating from).
- New `e2e/cross-browser.spec.ts` (12 tests) runs on Chromium+Firefox+WebKit; new
  `e2e/composition.spec.ts` (7 tests, Chromium) covers adversarial multi-primitive scenarios.
  `motionState`/`settledMotionState` extracted from `demos.spec.ts` into `e2e/motion-state.ts`.
  `drag.page.ts` and `scroll.page.ts` gained minimal demo markup (hover/tap on the drag card;
  a moveTransform+moveSpringValue element chained off the scroll directive's own `progress`
  signal) so these compositions are actually exercisable, not just theoretical.
- Full verification gate green: 512 unit tests (up from 491), lint, build, format, `docs:check`,
  `api:check` (manually confirmed it fails on the deliberate export additions, then passes clean
  after regenerating the snapshot), `pack:check`, `build:prod`, `validate:consumer` (Angular 21 +
  22), e2e 101/101 across all three browsers (1 pre-existing, already-documented parallel-load
  flake retried clean — not introduced by this pass).

## Done — Spec 014 (1.2: Consumer DX & Imperative Motion) — released as 1.2.0

Driven by a grep audit of the local consumer checkouts (Volt UI, Palette Crafter, Lumen Icons,
Agentyx, Wisp, DevFlare, CV Builder, Quartz; ForgeCMS has no usage) — evidence table in the spec.
Pointer-based `moveWhileHover` (touch never hovers, no `preventDefault()`), `MoveTime` everywhere
timing is accepted (+ fractional-ms dev warning), `lift`/`press` presets, `MoveAnimator`
(`ElementRef`, `set()`, `clear()`, `pseudoElement`), `MoveTrigger` imperative mode + per-call
options (experimental), `finished` never hangs, MCP 0.2.0 (`get_guidelines`, narrow imports).
Also fixed along the way: `SmoothScrollService` page-scroll resync (spec 013's fix was inert), the
MCP snapshot extractor (empty since 1.1.0), and the dev-server/e2e break from PR #58. No focused
directive aggregates (decision in `ARCHITECTURE.md`), no `sequence()` (deferred), no experimental
API promoted. Gate results are recorded in the spec's "Verification notes".

## Known gotchas / open issues (do not "fix" these blindly — they are known)

- **Watch for the `disabled: false` hardcode pattern.** A directive that resolves
  `config.disabled` (folding in `moveDisabled`, OS reduced motion, and `MOVEMENT_CONFIG.disabled`)
  must pass that resolved value to `engine.play({ disabled: ... })` — not a literal `false`. This
  exact mistake has broken the `MOVEMENT_CONFIG.disabled` kill switch three separate times now
  (`moveScroll`/`moveParallax` in 0.7, `moveLayout`/`moveText`/`moveInView` in 0.9). `AnimationEngine.play()`
  keys off `options.disabled`, never `options.config.disabled`.
- `moveLeave` on its own cannot animate elements removed by `@if` — removal happens before the
  directive can run. Correct usage pairs it with `*movePresence`.
- Several directives are **one-shot by design** (`[move]` / `moveAnimate`, `moveEnter`, `moveLeave`,
  `moveInView`, `moveSmoothScroll`): they describe a single entrance or exit, so they ignore later
  input changes. This is the frozen 1.0 contract, not a gap — see the reactivity table in
  `ARCHITECTURE.md`. `moveLoop`, `moveText` and `[moveAnimation]` **are** reactive.
- **`[moveAnimation]` compares its `animate` state by value, deliberately.** Templates bind an object
  literal, which is a new reference every change detection pass; a reference comparison would replay
  the animation forever. Do not "simplify" it to an identity check.
- **`SharedLayoutRegistry` has no release-on-destroy, deliberately.** A `moveLayoutId` handover
  destroys the outgoing element and creates the incoming one in the same pass with no guaranteed
  order, so dropping the entry alongside its element loses the rect in exactly the case the feature
  exists for. Entries age out via `SHARED_LAYOUT_MAX_AGE_MS` instead.
- **`*movePresenceFor` revives returning keys _before_ its placement loop, not inside it.** Reviving
  inline made the loop skip the very entry it was about to place, and the resulting view-container
  index could run past the end. Its leave resolution also has to `markForCheck()`: it runs from a
  settled promise, outside change detection, so a zoneless app would never check the views it
  creates or removes there.
- **`SmoothScrollService` is a root singleton.** `[moveSmoothScroll]` on a second element (or a
  manual `.init()` call while a directive already owns it) now warns in dev mode instead of
  silently doing nothing (spec 008); it is still a real API-shape limit, not just a missing
  warning, so the directive stays experimental. `activeElement` exposes which element currently
  owns it.
- **`SmoothScrollService` governs the page scroll only.** Anything that also supports a custom
  container (`moveScroll`, `moveParallax`) must defer to it _only_ when no container is set —
  getting this wrong left `moveScrollContainer` completely inert on any site using smooth scroll.
  The container's own `scrollTop` always wins.
- **The demo site does NOT exercise the published package** — `vite.config.ts` aliases
  `movement` to the library source. Only `pnpm validate:consumer` compiles the real tarball. A
  green CI job other than that one is not evidence the package installs.
- `docs:check` runs in CI: renaming any selector or input now fails the build until
  `src/app/shared/api/directive-reference.ts` is updated in the same commit. That is intentional.
- **The engine writes atomic `translate` / `scale` / `rotate`, and only switches to a composed
  `transform` when the element already has one.** Asserting on `getComputedStyle(el).transform`
  alone will report `"none"` for a working animation. Read every channel (see `motionState()` in
  `e2e/demos.spec.ts`). Pinned by a unit test; do not "unify" it.
- Several directives defer their first play by a microtask, and `moveText` / `moveInView` need an
  `IntersectionObserver` hit. Tests that only call `detectChanges()` pass vacuously — always await
  `whenStable()` and include a control case.
- **`pnpm e2e` piped through `tail` reports the wrong exit code.** `playwright test | tail -40`
  yields `tail`'s status, so a total webServer failure looks like a pass. Redirect to a file and
  echo `$?` instead. Related: `reuseExistingServer: true` means a **stale `vite` left running on
  the e2e port** gets reused — one that outlived a library change serves a cached module graph and
  answers HTTP 500, and the suite dies on a 120s readiness timeout that looks nothing like the real
  cause. Check `lsof -ti:5174` and `curl` the port before believing an e2e failure.
- **Never assert an absence with `expect.poll`.** `expect.poll(...).toBe(0)` on an animation count
  matches its first sample (before anything is created) and silently tests nothing. Wait a settle
  window, then assert once. Playwright's `reducedMotion` fixture does not reach `matchMedia` here;
  use `page.emulateMedia({ reducedMotion: 'reduce' })`.
- **A component `@Input`/`input()` literally named `id` (or another global HTML attribute name)
  still lands on the host element as a real DOM attribute**, even though Angular also reads it as
  the input's initial value — a static-text attribute binding on a component tag is still a real
  attribute in the rendered DOM. `RangeSlider` originally took `id`, which collided with its own
  inner `<input [id]>` and produced two elements sharing one id. Renamed to `controlId`. Same class
  of bug VoltUI's own changelog independently flagged and fixed. Avoid naming a component input
  after any standard HTML attribute (`id`, `class`, `style`, `title`, ...).
- **`MoveParallaxDirective`'s custom-container scroll only reliably engages from a real wheel
  gesture in tests** (`page.mouse.wheel(...)` over the container) — a synthetic
  `container.dispatchEvent(new Event('scroll'))` after setting `scrollTop` directly did not move
  the layers in the e2e run, even though it does in a manually-driven browser session. If a
  parallax/scroll e2e assertion mysteriously sees no movement, try a real wheel gesture before
  assuming the directive is broken.
- **A newly discovered, pre-existing `lumen-icons` bug (not caused by anything in this repo):**
  any `<lmn-*>` icon nested as projected content inside a `@voltui/components` component (confirmed
  on `<lmn-sparkles>` inside `volt-badge` and `<lmn-arrow-right slot="trailing">` inside
  `volt-button`, both in `templates/sections/hero/hero.ts`) throws `NG0500` during hydration.
  Reproduced identically at `lumen-icons@0.1.0` and `0.2.0`. `ngSkipHydration` on the icon's own
  host tag did not suppress it. Console-only today (the icon still renders correctly after
  hydration's recovery) — needs a real fix in the `lumen-icons` package itself, not here.
- **`public/web-editor-lite.min.js` is a manually-downloaded static asset, not an npm dependency** —
  fetched directly from the `vertex` repo's GitHub Release (its own installer script runs arbitrary
  piped code, which this environment correctly refuses to execute; `curl` to the named asset is the
  same result without that). No update mechanism exists yet — see spec 011 Follow-ups.
- The e2e tests known to flake under parallel load (STATE.md's "Next up" #2) grew from 4 to 6 with
  spec 010's new `animate` and `enter` demo tests — both are rock-solid single-worker
  (`--workers=1 --repeat-each=3`, 6/6) and only flake under the default parallel worker count, same
  as the 4 pre-existing ones. Not a new problem, just a bigger instance of the tracked one.
  **Mitigated 2026-08-28**: `playwright.config.ts` now forces `workers: 1` when `process.env.CI` is
  set (local runs stay parallel) — the PR #44 merge to `main` failed CI on 4 of these plus a new
  `in-view` and a webkit cross-browser flake, all cross-test contention under the default parallel
  worker count, not real regressions. Verified locally with `CI=1 pnpm exec playwright test
--workers=1 --repeat-each=2` against all 6 named tests: 5 now pass clean every time; `enter demo
replays with the newly selected preset` still flakes once per repeat even single-worker (a real,
  separate timing sensitivity in that test/demo, not parallelism) but passes on `retries: 1`'s
  built-in retry both times — so the job-level fix still holds, it just isn't a total fix for that
  one test. Root cause addressed generically rather than one test at a time; "Next up" #2 below is
  superseded by this.
  **Follow-up same day**: `workers: 1` alone did not make CI green — the very next push (a
  bookkeeping-only merge, no app/library changes) failed CI again on `smooth scroll demo exposes
the live service readout`, twice in a row (exhausting `retries: 1`), even single-worker. Root
  cause was a genuine test race, not parallelism: the test read `smooth-scroll-active`'s
  `.textContent()` **once**, immediately after `page.goto()`. That testid is SSR-rendered as "no"
  (`isPlatformBrowser` is false on the server) and only flips to the real client value once
  hydration runs a change-detection pass — on a slow-enough runner the test can catch that stale
  pre-hydration "no" and lock in the wrong expected value before the client settles. Proven by the
  failure itself: `Received: 400` on an assertion that expected `0` — `SmoothScrollService.scrollTo`
  only ever writes a non-zero value when `#scrollElement` is actually set, so the service _was_
  active; the test's `active` read was just stale. Fixed in `e2e/demos.spec.ts` by moving the
  `active` read inside the existing `expect.poll` alongside the value read, so both are re-derived
  together on every poll tick instead of the `active` flag being captured once up front. This is
  the kind of SSR/hydration race worth checking for in any e2e assertion that reads page state
  immediately after `goto()` without waiting for it to settle — grep for other bare `.textContent()`
  reads taken right after navigation before assuming a future CI flake here is "just" parallelism.
- **`projects/movement-mcp/` (spec 012) is a fully standalone pnpm package, deliberately not part
  of any workspace.** Its own `node_modules`/`pnpm-lock.yaml`, own `pnpm install`
  (`pnpm run mcp:install` from root). This is why `angular-movement`'s own `package.json` still has
  zero new dependencies — the MCP SDK lives only in that package. `ng lint` / `ng build` don't see
  it (not registered in `angular.json`); use `pnpm run mcp:build` / `mcp:test` / `mcp:pack:check`.
  Regenerate its embedded API data with `pnpm run mcp:snapshot` after any directive API change —
  it is not wired into `docs:check` yet (see Next up). Published independently via
  `.github/workflows/release-mcp.yml` on a `mcp-v*.*.*` tag (not `v*.*.*` — that's
  `angular-movement`'s own), reusing the same `NPM_TOKEN` secret; see `RELEASE_CHECKLIST.md`.
- **`pnpm --dir <path> publish` is broken in this repo's pnpm version (10.30.1)** — it mis-delegates
  to a raw `npm publish` and fails with `EUSAGE`, even though `pnpm --dir <path> pack` works fine.
  `mcp:publish` and `release-mcp.yml` both `cd` into `projects/movement-mcp` instead of using
  `--dir` for the `publish` step specifically. If a future script needs `pnpm publish` on a
  non-cwd package, use `cd`, not `--dir`.
- **`engines/active-player-registry.ts`'s preemption is deliberately one-directional.** It exists
  so `MoveDragDirective` can cancel an in-flight engine-driven animation on the same host at
  `pointerdown` — it does **not** make a new engine-driven animation cancel a previous one on the
  same element (e.g. a variant change does not cancel a running hover animation). Two WAAPI
  animations composing concurrently on different properties is normal, desired layering; only
  drag's bypass of WAAPI needed the fix. Do not "generalize" this into a general engine-vs-engine
  cancellation policy — that would be a new regression, not a fix (see spec 013 / ARCHITECTURE.md
  "Transform ownership and composition").
- **`moveTransform()`'s discretely-falls-back warning dedup (`warnedMismatchedPairs` in
  `move-values.ts`) is a module-level `Set`, not scoped per call or per test.** It persists for the
  lifetime of the process/test file. Tests asserting on it must use pair values unique to that
  test (see `move-values.spec.ts`) or the assertion can pass vacuously because an earlier test
  already warned for the same pair.
- **RAF-count assertions in library unit tests are contaminated by Angular's own zoneless
  change-detection scheduler**, which also calls the global `requestAnimationFrame` — confirmed
  while writing the spec 013 Motion Values benchmarks (`move-values.spec.ts`). A bare
  `expect(rafMock).toHaveBeenCalledTimes(N)` after `fixture.detectChanges()` is not reliable; use a
  delta against a same-test baseline plus a bounded allowance instead (see
  `FRAMEWORK_RAF_ALLOWANCE` in that file), not an exact count.
- ~~`.claude/scripts/api-surface.mjs`'s signal regex requires an explicit generic~~ — **fixed in
  spec 014**, together with a worse bug in the same script: it read `MOVEMENT_DIRECTIVES`'s literal
  entries only, so after spec 013 turned it into `[...STABLE, ...EXPERIMENTAL]` every
  `pnpm mcp:snapshot` produced **zero directives** (the published 0.1.0 predates spec 013, so it was
  never shipped empty). The script now follows spreads; `movement-mcp/src/snapshot.spec.ts` pins the
  committed snapshot at 21 directives.
- **The dev server (and therefore all of e2e) was broken on `main` from PR #58 (Umami) until spec
  014**: `src/main.ts` reads `import.meta.env`, but `tsconfig.app.json` declared `types: ["node"]`
  only, so the Analog dev server failed to compile `main.ts` and served no client JS. `pnpm build`
  still passed, which hid it; CI failed on every PR since. Fixed by adding `"vite/client"` to
  `types`. If e2e ever fails wholesale with every page un-hydrated, check the `[WebServer]` lines in
  the Playwright output for a `Pre-transform error` first.
- **E2E: wait for hydration before driving SSR-rendered controls.** A `selectOption`/`click` that
  lands before hydration hits the server markup and is silently dropped — this failed `main` CI on
  every push after PR #69 (`enter demo replays…`, WebKit `moveLeave…`). Use `waitForHydration` from
  `e2e/hydration.ts` before the first interaction.
- **E2E hydration waits must compare, not `typeof`-truthy-check.** `typeof window.ng?.getComponent`
  is always a non-empty (truthy) string, so `waitForFunction(() => typeof …)` returns immediately.
  Use `=== 'function'`. With no client JS, tests like "touchstart is not default-prevented" pass
  vacuously against the SSR markup — which is exactly what happened on the first spec 014 run.
- **The demo site runs `SmoothScrollService` app-wide** (`src/app/app.ts`). Page `scroll` events
  fire on the Document, not `documentElement` — the spec 013 resync listener was attached to the
  latter and never ran, so keyboard/programmatic scrolling was snapped back on every page (and
  Playwright's own scroll-into-view before a tap/click got reverted). Fixed in spec 014; the RAF
  loop also no longer writes `scrollTop` while idle.
- **Directive timing inputs keep a numeric _read_ type.** `moveDuration` etc. are
  `input<number | undefined, unknown>` with a `MoveTime`-parsing transform, so the published
  declarations did not change. Do not "tidy" them into `input<MoveTime>` — that changes every
  directive's `.d.ts` and pushes string handling into engine math.
- **Pseudo-element animations never commit, never fill forwards, never register as the host's
  active player** (`AnimationEngine.#playPseudoElement`). Each of those is load-bearing — see
  "Pseudo-element path" in `ARCHITECTURE.md`.

## Next up (priority order)

1. **Tag `mcp-v0.2.0`** — `1.2.0` is out; the MCP server bump is committed but not yet published.
2. ~~Cut the spec 009 changes as a release~~ — done long ago (1.0.0, then 1.1.0).
3. ~~At least six e2e tests are now known to flake under parallel load~~ — **mitigated 2026-08-28**:
   `playwright.config.ts` forces `workers: 1` in CI (see gotchas above) instead of fixing each test
   individually. Watch a few more CI runs to confirm the fix holds before considering this closed
   for good.
4. Toolchain upgrade: this repo builds on Angular 21 / TypeScript 5.9 while supporting consumers on
   Angular 22 / TypeScript 6. Needs its own spec.
5. Add Angular 22 to the CI matrix for the library's own unit tests, not just the consumer app.
6. SSR-render the built package in the consumer fixture (needs an `ssr.entry` server).
7. ~~Revisit a secondary `angular-movement/experimental` entry point~~ — **decided** in spec 009:
   no secondary entry point for 1.0 (Option A, see `ROADMAP.md`). Not open anymore.
8. ~~Publish `angular-movement-mcp` 0.1.0~~ — **done 2026-08-28**: `mcp-v0.1.0` tag pushed,
   `.github/workflows/release-mcp.yml` published it to npm with provenance. Verified end-to-end
   with `npx angular-movement-mcp@latest init` in a scratch dir — writes `.mcp.json` and copies the
   skill correctly. Remaining follow-up from spec 012: consider a Claude Code plugin/marketplace
   listing once a marketplace account exists (the signal regex was fixed in spec 014).

**Demo site now documents the MCP server + skill.** New `src/app/pages/docs/mcp.page.ts`
(`/docs/mcp`, sidebar group "AI Tooling", wired into the `presets → mcp → /demos` footer-nav
chain) explains `angular-movement-mcp`/the `movement-usage` skill and gives the
`npx angular-movement-mcp init` command — now a real, working command (see #8 above). Demo-site-only
change, not a library change — no `CHANGELOG.md` entry (that file tracks the published npm
packages, not the site). Treated as a doc tweak (`SDD-WORKFLOW.md`'s non-trivial-task threshold),
so no spec was written for it.

## Release process (when asked to release)

Releases are automated — read `docs/RELEASING.md`. Review the open `chore(release)` PR and merge it
(after user confirmation); do not bump versions, tag or publish by hand. `RELEASE_CHECKLIST.md` is the
review list.

---

## How to update this file (mandatory after finishing a task)

1. Update **Last updated** date and any changed version numbers.
2. Move completed items into "What is DONE"; add new work to "In progress".
3. If you discovered a new gotcha, add it to "Known gotchas".
4. Keep this file under ~80 lines — it must stay cheap to load into every session. Summarize; don't append forever.
