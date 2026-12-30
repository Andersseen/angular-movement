---
title: Side drawer (side panel)
description: A drawer that slides in from the edge over the page, for filters, a menu or a cart, with the focus handled by the browser.
group: Recipes
order: 5
---

A drawer is a dialog attached to an edge of the screen: filters, a cart, a mobile menu. It uses the same `<dialog>` as [the modal](/docs/recipes/dialog), so the focus stays inside and <kbd>Escape</kbd> closes it. Only the movement changes.

::demo[recipe-drawer]

:::tabs Code

:::tab Component

::source{file="src/docs-snippets/recipes/drawer.ts" region="recipe-drawer" title="drawer.ts"}

:::tab Styles

::source{file="src/docs-snippets/recipes/drawer.css" region="recipe-drawer" title="drawer.css"}

:::

## How it works

- `x: ['100%', '0%']` moves the panel by its own width, whatever that is. For a drawer on the left, use `'-100%'` and `justify-self: start`.
- The panel and the dimmed layer have the same duration, so the drawer never crosses a page that is already bright.
- `*movePresence` waits for both before removing the dialog.

## Focus and keyboard

| Action                     | Result                                                  |
| -------------------------- | ------------------------------------------------------- |
| Open                       | Focus goes to the first control, the close button       |
| Tab, Shift + Tab           | Stay inside the drawer                                  |
| Escape, or a click outside | Closes it; focus goes back to the button that opened it |

If the page behind has to stay usable, it is not a modal: call `show()` instead of `showModal()` and add your own Escape key.

## With reduced motion

The drawer does not slide. It fades in at its place.
