# Spec 033 — moveStagger counts only the children that arrive or leave together

- **Status:** done
- **Created:** 2026-12-30
- **Last updated:** 2026-12-30
- **Breaks public API:** no (`MoveStaggerDirective` gains the methods `getEnterDelay()` and `leave()`)
- **Related:** second external audit, phase 2; spec 030 (the same rule for `moveInView`)

## Problem / motivation

`getDelay()` orders an element among every registered child, however long ago they arrived. With 40 rows and
a 50 ms step, row 41 stayed invisible for 2 000 ms. Exits reused the delay of the entrance, so removing row
40 did nothing visible for 1 950 ms.

## Proposed solution

- **Entrances.** Children registered in the same change-detection pass form a group; the direction applies
  inside it. A pass is synchronous, so its first microtask closes the group, before any child reads its delay.
- **Exits.** Rows that start leaving in the same pass form their own group, separate from the ones that enter
  in that pass. Removing one row answers at once; emptying a list still cascades as before.
- `getDelay()` is public and keeps its meaning: the position in the whole list.

## Out of scope

- A later change of state in `moveAnimation` or `moveVariants` is still ordered among every child, because
  lists usually change state together. One row that changes alone waits for its position.
- `moveLeave`, which never took a delay from `moveStagger`.
- A maximum for the total delay. Proposed, not decided.

## Acceptance criteria

- [x] First load of 40 rows unchanged; a row added at the end, start and middle has delay 0; three together
      have 0, 50 and 100 ms; four directives, `@for` and `*movePresenceFor` (`e2e-library/late-stagger.spec.ts`)
- [x] `last` and `center` inside the group; `moveDelay` kept in and out (same file)
- [x] One exit has no delay, exits together cascade, mixed changes do not share a group (same file)
- [x] Unit test in `move-stagger.directive.spec.ts`
- [x] Guide, CHANGELOG.md (Unreleased) and docs/ai/STATE.md updated

## Verification notes

Before the change 16 of the 17 browser tests failed in Chromium; after it all pass. Firefox and WebKit run in
CI (`runtime-lifecycle` job).
