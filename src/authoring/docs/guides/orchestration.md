---
title: Coordinating motion
description: Run sequence, parallel and stagger steps with a lifetime your component owns, so a cancelled or superseded flow never runs its next stage. Experimental.
group: Guides
order: 16
---

> **Experimental.** [[api:injectMotionScope]] may change between minor versions. Stable APIs are unaffected by it.

## When you need it

| You want                                                         | Use                              |
| ---------------------------------------------------------------- | -------------------------------- |
| One animation from TypeScript, nothing depends on how it ends    | [[api:MoveAnimator]]             |
| Template-driven state changes                                    | `moveVariants` / `moveAnimation` |
| Children that start with a delay, with no completion to wait for | `moveStagger`                    |
| An imperative handle for one element in a template               | `moveTrigger` (experimental)     |
| Several stages that must not continue once they are obsolete     | `injectMotionScope()`            |

These are not interchangeable. `moveStagger` and variant orchestration compute delays; they do not know
when anything finished. `MoveAnimator.animate()` returns a handle whose `finished` promise resolves on
completion **and** on cancellation, which is why a hand-written chain needs its own guards.

## Ownership

Call `injectMotionScope()` where you would call `inject()`. The scope belongs to that component,
directive or service: when the owner is destroyed, the running animations and delays are cancelled and
later `run()` calls do nothing.

A scope runs **one operation at a time**. Calling `run()` again supersedes the previous run. For two
workflows that may overlap, create two scopes.

## Sequence, parallel, stagger and nesting

Inside `run()`, a sequence is `await`, a parallel group is `Promise.all`, and nesting is an async function
that takes the context.

- `m.animate(target, keyframes, options)` resolves when that animation finishes naturally.
- `m.stagger(targets, keyframes, { each, from })` starts each target `each` later than the previous one and
  resolves when all of them finished. Targets that have not started yet are cancelled with the run.
- `m.delay(time)` is a pause between visual stages.
- `m.wait(promise)` awaits application work and continues only if the run is still current. Catch a
  rejection to animate a failure; if you do not, the run is `failed`. A cancelled run also lands in that
  `catch`, where every further `m.` call rejects.

A run completes only after every step it started has finished, including steps you did not await.

## Dashboard workflow

::source{file="src/docs-snippets/orchestration.ts" region="orchestration-dashboard" title="details-workflow.ts"}

## Command palette

::source{file="src/docs-snippets/orchestration.ts" region="orchestration-palette" title="command-palette.ts"}

## Cancellation and results

Cancel with `scope.cancel()`, by starting another run, or by destroying the owner. The step in progress
rejects inside your function, so nothing after it executes, and every sibling is cancelled. `run()` itself
never rejects. It resolves with:

| `status`    | Meaning                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| `completed` | Every stage ran. `value` is what your function returned. `motionSkipped` is true when nothing moved. |
| `cancelled` | `reason`: `superseded`, `cancelled`, `destroyed` or `interrupted`.                                   |
| `failed`    | A step or your code threw. `error` holds it, and development builds warn.                            |

`interrupted` means a step lost its animation or target: a `moveDrag` gesture, `MoveAnimator.set()` or
`clear()`, another scope writing the same property, an external `Animation.cancel()`, or a missing or
detached element. One interrupted child cancels the whole run.

The scope never runs business logic for you. Update your signals after an `await` (which only continues
while the run is current), or after checking `result.status === 'completed'`.

## Common mistakes

- **Awaiting outside the context.** `await this.api.save()` keeps running your code after a cancellation
  until the next `m.` call. Use `await m.wait(this.api.save())`, and pass `m.signal` to the request.
- **Swallowing the cancellation.** A `try`/`catch` around steps also catches it. Later `m.` calls still
  reject, but other statements run: rethrow if `m.signal.aborted`.
- **Business time in `m.delay()`.** It is skipped under reduced motion. Time the application needs belongs
  in `m.wait()`.
- **Looping inside a run.** Infinite iterations are rejected; use `moveLoop` or `MoveAnimator`.
- **Expecting a cancelled step to stay where it was.** Like every Movement cancellation, the element
  returns to its last committed style. Give the next stage explicit first keyframes.

## Composition boundaries

Ownership is tracked per element, pseudo-element and written CSS property, between scoped steps only.

| Combination                                                                                                 | Behaviour                                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `opacity` and `x` on one element                                                                            | Both run.                                                                                                      |
| `x` and `scale` on one element without an inline `transform`                                                | Both run (separate CSS properties).                                                                            |
| The same property, or two transforms composed into an inline `transform`                                    | The newer step wins; the older run is `interrupted`.                                                           |
| `moveDrag` starting, `MoveAnimator.set()` / `clear()`                                                       | Take every property of the element.                                                                            |
| A scoped step and a hover, tap, variants, layout or `MoveAnimator.animate()` animation on the same property | **Not arbitrated.** Native WAAPI layering applies and the later finisher's value stays. Use separate elements. |
| A removed `movePresence` view                                                                               | The owner's destruction cancels the run; a detached target interrupts it.                                      |

## Reduced motion and SSR

Under reduced motion or `disabled`, steps commit their end state immediately and `m.delay()` is skipped:
the stages still run in order and the run is `completed` with `motionSkipped: true`. The preference is read
at each step; an animation already running is not restarted when it changes.

On the server a run executes its stages without animating, applying styles or creating timers. Start runs
from user events or `afterNextRender`, so server HTML stays visible without JavaScript.

See the [live demo](/demos/orchestration).
