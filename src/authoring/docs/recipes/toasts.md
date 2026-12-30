---
title: Toasts (notifications)
description: Short notices that enter, wait and leave on their own, are announced by screen readers and pause while someone reads them.
group: Recipes
order: 7
---

A toast confirms something without interrupting. It has to be announced, it must not take the focus, and it must not disappear while someone is reading it.

::demo[recipe-toasts]

:::tabs Code

:::tab Component

::source{file="src/docs-snippets/recipes/toasts.ts" region="recipe-toasts" title="toasts.ts"}

:::tab Styles

::source{file="src/docs-snippets/recipes/toasts.css" region="recipe-toasts" title="toasts.css"}

:::

## How it works

- `*movePresenceFor` keeps each toast in the page until its leave animation ends. Track by `id`, never by index.
- A new toast enters at the bottom and the oldest is at the top, so when it leaves nothing else moves.
- Hovering, or moving the focus into the list, stops the timers. They start again from the beginning on the way out.

Use a toast only for what can be missed. An error that needs an answer belongs in the page or in [a dialog](/docs/recipes/dialog).

## Focus and keyboard

- The list has `role="status"` and is always in the page, empty or not. A screen reader announces what is added to it without moving the focus.
- The dismiss button says which toast it closes. After dismissing, the focus goes back to **Save** instead of being lost.

## With reduced motion

Toasts fade in and out at their place. The time they stay is the same.
