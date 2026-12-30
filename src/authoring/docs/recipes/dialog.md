---
title: Dialog (modal)
description: A modal dialog that fades in and out, keeps the focus inside, closes with Escape and gives the focus back.
group: Recipes
order: 4
---

A modal asks for an answer before anything else. The browser already has one: `<dialog>` with `showModal()`. It keeps the focus inside, closes with <kbd>Escape</kbd> and gives the focus back to the button that opened it. What it does not do is stay in the page long enough to leave with an animation, and that is what [[api:MovePresenceDirective]] adds.

::demo[recipe-dialog]

:::tabs Code

:::tab Component

::source{file="src/docs-snippets/recipes/dialog.ts" region="recipe-dialog" title="dialog.ts"}

:::tab Styles

::source{file="src/docs-snippets/recipes/dialog.css" region="recipe-dialog" title="dialog.css"}

:::

## How it works

- `*movePresence` creates the dialog when `open` is true and removes it after both leave animations: the dimmed layer and the panel.
- Every way of closing (Escape, a button of `form method="dialog"`, a click outside) ends in the browser's `close` event, which sets `open` to false. There is one path to test.
- After `close()` the browser no longer shows the dialog in its top layer. The `.overlay` styles keep it painted, with `position: fixed` and a `z-index`, while it leaves.
- Opening it again halfway through the exit continues from what is on screen.

## Focus and keyboard

| Action           | Result                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Open             | Focus goes to **Cancel**, which has `autofocus`: the safe answer to a destructive question |
| Tab, Shift + Tab | Stay inside the dialog                                                                     |
| Escape           | Closes it; focus goes back to the button that opened it                                    |

The focus goes back as soon as closing starts, not when the animation ends, so the keyboard never waits.

## With reduced motion

With `prefers-reduced-motion: reduce` the panel does not move: it only fades, briefly. The focus and the keys do the same.
