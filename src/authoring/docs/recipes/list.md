---
title: List with add and remove
description: Rows that open and close their own space when they are added or removed, with the focus moved to the next row.
group: Recipes
order: 8
---

When a row disappears at once, the eye loses its place. Here a new row opens its space and a removed one closes it, so the others slide instead of jumping.

::demo[recipe-list]

:::tabs Code

:::tab Component

::source{file="src/docs-snippets/recipes/list.ts" region="recipe-list" title="list.ts"}

:::tab Styles

::source{file="src/docs-snippets/recipes/list.css" region="recipe-list" title="list.css"}

:::

## How it works

- `*movePresenceFor` keeps a removed row until it has closed. Track by a stable `id`.
- The row animates `gridTemplateRows`, like [the accordion](/docs/recipes/accordion): no height to measure and no [[api:MoveLayoutDirective]], which is experimental.
- Adding a row while another leaves is safe: each one has its own animation.

For rows that enter together, such as a first load, add [`moveStagger`](/docs/guides/stagger-and-scroll) to the list.

## Focus and keyboard

- The button that removes a row leaves with it. The focus moves in the same handler to the next row, to the previous one if it was the last, or to the input if the list is empty.
- `role="status"` announces each change and how many tasks are left.

## With reduced motion

Rows appear and disappear without opening the space gradually; they only fade.
