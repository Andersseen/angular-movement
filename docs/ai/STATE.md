# STATE — Current Project Status

> **Living document.** Whoever finishes a task MUST update this file (see "How to update" at the bottom).
> It describes the present only; finished milestones move to `docs/ai/STATE-HISTORY.md`.

**Last updated:** 2026-12-31

## Current state (verified 2026-12-31)

| Item                   | State                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `main`                 | `b64dc7a` (PR #179). Library source `angular-movement@1.9.1`, MCP source `angular-movement-mcp@0.2.0`          |
| npm `angular-movement` | `latest` = **1.9.1** (published 2026-12-30 by `release.yml`, with provenance). 1.3–1.6 never on npm            |
| GitHub Releases        | v1.9.1 published (Latest). v1.3.0–v1.6.1 remain drafts — never publish them                                    |
| Release pipeline       | Trusted publishing works (`npm-publish` env exists, no protection rules). Registry acceptance PASSED for 1.9.1 |
| npm MCP                | `latest` = 0.1.0. 0.2.0 failed to publish on 2026-12-30; see `docs/RELEASING.md`, "The MCP package"            |
| Angular peer range     | `^21.2.0 \|\| ^22.0.0`; repo builds on Angular 22.3                                                            |
| Site                   | Analog 2.x + Doqs 0.11 (Analog 3 blocked, see gotchas)                                                         |

## Last milestone: second audit (2026-12-30)

All phases are on `main` (PRs #176–#179): templates page, stagger of late children, home, docs by use case.
`/templates` provides `hydratedEntrances: 'skip'` for its own route only; demos and home keep the default.
Its setup files (`src/app/pages/templates/setup/`, `src/docs-snippets/template/`) are what a reader copies:
after changing the theme in `src/styles.css`, copy them into a new Angular app and compare.
The hero's kB figure is `src/app/shared/library-size.json`; `measure-bundle.mjs --assert` fails when it stops
being true. `examples/stackblitz` installs the published package: raise its range after a release, not before.
It pins `lru-cache` because StackBlitz cannot run the minified file of later versions (Angular CLI does not
start: "Cannot write private member #e"); open the example there before removing the pin.
Recipes (`/docs/recipes/*`) run the very files they show, `src/docs-snippets/recipes`. The search ranks guides
first because `weigh-search.mjs` marks the reference pages before the index is built.
`scripts/generate-readme-images.mjs` also renders `public/og-image.png`.

## Previous milestone: external audit (2026-12-24)

All phases are on `main` (PRs #157–#163, #165–#168) and published in 1.9.0: specs 030, 031 (interruptions)
and 032 (`hydratedEntrances`), and leaving elements that are `inert`. Left for the maintainer: a VoiceOver
and NVDA pass, publishing the MCP 0.2.0 and choosing which old documents to archive (listed in PR #162).

The home page has eight sections (`e2e/home.spec.ts` counts them). The live editor is a tab of the
examples window, which must fit under the header at 1440 × 900 or its controls are out of reach.

## Open limitations (recorded, not claimed)

- No physical iOS/Android device, real Safari, VoiceOver or NVDA run in any milestone.
- A real background tab (`visibilitychange`) is not automatable in Playwright; hidden-tab behaviour is
  verified with emulated frame suspension only.
- Unscoped animations are not arbitrated against `injectMotionScope` steps (spec 025).
- `SmoothScrollService` stays experimental; interpolation is per frame (refresh-rate dependent).

## Known gotchas / open issues (do not "fix" these blindly — they are known)

- **`moveStagger` groups by change-detection pass** (spec 033). `register()` opens the group and its first
  microtask closes it, so a directive reads `getEnterDelay()` in a microtask or an effect, never before its
  siblings registered. A change of state later still uses `getDelay()`, the place in the whole list.

- **A light-theme visitor's click on the theme button before hydration is dropped.** The server renders the
  dark icon, hydration replaces it, and the replayed event's target is gone. Harmless: that button offered
  "Switch to light theme" to someone already in light. Tests of event replay must emulate dark.
- **Static prerender on Angular's Vite plugin 2.9.1** can lose compiled output when the client
  build ends before SSR. Run 48494260211 caught the malformed `/demos/orchestration` page.
  Spec 027 tracks updating Analog and validating HTML during the production build.
- **A Release PR merged while an earlier push's release run is inside release-please leaves a stale
  duplicate PR** (#121 → #132). `prepare` now rejects it; close it, never merge it (`docs/RELEASING.md`).
- **Every `moveInView` has its own IntersectionObserver**, and microtasks run between their callbacks. A
  stagger group therefore closes on the next animation frame (`MoveStaggerDirective.enter`), not in a
  microtask.
- **`moveText` words are `white-space: nowrap` boxes only when the browser could not break them
  unsplit** (`canBreakWords`, `BREAKS_INSIDE`). An unconditional `nowrap` overflows more than plain text;
  none at all lets flex and grid shrink the host below its longest word.
- **Exits return a player that is cancelled when the element is shown again.** `LeaveCycle.back()` cancels
  it, which resolves `finished`; the presence directives already ignore a leave they revived.
- **Playwright's ARIA snapshot ignores `inert`.** Assert on the attribute, or on Chromium's own tree
  through CDP (`e2e-library/leaving-inert.spec.ts`).
- **`e2e-library/` runs against `dist/movement`**: rebuild the library before `pnpm e2e:library`.
- **Playwright keeps every page `visible`.** CDP `Page.setWebLifecycleState`, minimising and covering
  tabs do not stop `requestAnimationFrame`; the lifecycle harness emulates suspension in-page.
- **Springs take one Euler step when it is stable, else the exact solution** (`engines/spring-step.ts`).
  Keep both spring paths on it. Sub-stepping is not enough: with uneven frames a lightly damped stiff
  spring gained energy about 2,000-fold (property test in `spring-step.spec.ts`).
- **No array spread or other iterator at module top level in the library.** Bundlers keep it, and
  whatever it references. `MOVEMENT_DIRECTIVES` was one, so no application ever tree-shook a directive.
  `scripts/measure-bundle.mjs --assert` fails if it comes back.
- **`role="status"` with `moveText` gets an `aria-label`** (pinned by a test since spec 026) although its
  native twin has none; grouping roles get the hidden copy.
- **`moveText` names only nameable hosts.** Generic hosts get a `[data-move-text-label]` visually
  hidden copy; do not "simplify" back to `aria-label` everywhere.
- **Analog 3.x is blocked:** `@doqs/analog` (pinned 0.11.0; newest 0.16.0 on 2026-12-09) peers on
  `@analogjs/content@^2.9`, and under 3.0.1 the prerender emitted no HTML. Retry when Doqs supports
  Analog 3; never use `--legacy-peer-deps` for it.
- WebKit `commitStyles()` can write the start keyframe; see `base-player.ts` before touching commits.
- Transform values go through `engines/css-value.ts`; never `Number()` a keyframe value.
- release-please-action outputs for a non-root package are prefixed with its path; a GitHub job without
  a status function is skipped when **any** ancestor was skipped.
- Playwright actions that wait for stability never finish on a running marquee.
- A narrow esbuild bundle of the FESM does not measure real app size; use it for deltas only.
- **Watch for the `disabled: false` hardcode pattern.** A directive that resolves
  `config.disabled` (folding in `moveDisabled`, OS reduced motion, and `MOVEMENT_CONFIG.disabled`)
  must pass that resolved value to `engine.play({ disabled: ... })` — not a literal `false`. This
  exact mistake has broken the `MOVEMENT_CONFIG.disabled` kill switch three separate times now
  (`moveScroll`/`moveParallax` in 0.7, `moveLayout`/`moveText`/`moveInView` in 0.9). Combine the
  flags with `motionOff()`; anything endless also tracks `MotionPreference.reduced()`. `AnimationEngine.play()`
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

1. MCP 0.2.0: move the `mcp-v0.2.0` tag to a commit with the fixed workflow (`docs/RELEASING.md`, "The MCP package").
2. Restrict the `npm-publish` environment to `main`; after MCP moves to OIDC, delete `NPM_TOKEN`.
3. Physical-device and screen-reader passes (`docs/v2/evidence/1.9/README.md` has the manual script).
4. Analog 3 once Doqs supports it.

## Release process (when asked to release)

Releases are automated — read `docs/RELEASING.md`. Review the open `chore(release)` PR and merge it
(after user confirmation, and only when no Release run is in progress); do not bump versions, tag or
publish by hand. `RELEASE_CHECKLIST.md` is the review list.

---

## How to update this file (mandatory after finishing a task)

1. Update **Last updated** and the "Current state" table (verify with `npm view`, `gh release list`).
2. Replace "In progress" with the active milestone; move the finished one to `STATE-HISTORY.md`.
3. If you discovered a new gotcha, add it to "Known gotchas".
4. Keep this file short — it is loaded into every session. Summarize; don't append forever.
