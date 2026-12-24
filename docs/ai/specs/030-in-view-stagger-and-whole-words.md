# Spec 030 — moveInView joins moveStagger; moveText keeps words whole

- **Status:** done
- **Created:** 2026-12-23
- **Last updated:** 2026-12-23
- **Breaks public API:** no (`MoveStaggerDirective` gains the methods `enter()` and `ngOnDestroy()`)
- **Related:** external audit, phase 1

## Problem / motivation

1. `moveInView` never read `MOVE_STAGGER_PARENT`, so the "Staggered grid" of the README and two guide
   examples animated every child with no delay.
2. `moveText` with `chars` made every letter an `inline-block`, so lines broke between letters. White
   space was left as loose text nodes next to `aria-hidden` letters: Orca with Firefox read a heading,
   link or button of several words as a single space.
3. Documentation examples were compiled, never run, which is how 1 went unnoticed.

## Proposed solution

- **Stagger by group (maintainer's decision, 2026-12-23).** Children that enter the viewport in the same
  frame form a group; `first`, `last` and `center` are computed inside it and added to `moveDelay`. A
  child that appears alone starts at once, wherever it is in the list. With `moveInViewOnce="false"`
  every pass forms new groups. The group closes on the next animation frame, because browsers run the
  observers' callbacks in one task with microtasks in between.
- **One hidden container.** `host > [accessible copy] + span[aria-hidden] > word > character`. White
  space is text inside the container. Each word is a box a line cannot break, unless the browser could
  break that word without the directive (hyphens, `overflow-wrap`, `word-break`, `hyphens: auto`).
  CJK characters stay breakable. Both split modes use the same structure.
- **`e2e-library/`** mounts templates and the exact files of `src/docs-snippets` against the built
  library, in the three engines, without the demo site.

## Out of scope

- Cascading a group after the previous one has finished; two groups can overlap.
- Line breaking for scripts that need a dictionary (Thai, Lao, Khmer): a run without spaces is one word.

## Acceptance criteria

- [x] Delays 0, 80 and 160 ms with `moveInView`, all directions, `moveInViewOnce="false"`
      (`e2e-library/in-view-stagger.spec.ts`)
- [x] At 360 px no word that fits on a line is divided, and a wider word overflows no more than unsplit
      (`e2e-library/text.spec.ts`)
- [x] No text node outside the hidden container except the accessible copy (same file)
- [x] The stagger, text, presence and variants examples run and animate
      (`e2e-library/docs-snippets.spec.ts`)
- [x] Unit tests in `move-in-view.directive.spec.ts` and `move-text.directive.spec.ts`
- [x] CHANGELOG.md (Unreleased) and docs/ai/STATE.md updated

## Verification notes

Before the change 14 of the 29 browser tests failed in Chromium; after it all pass. Firefox and WebKit
run in CI (`runtime-lifecycle` job). Orca itself was not run.
