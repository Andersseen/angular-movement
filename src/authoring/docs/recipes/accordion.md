---
title: Accordion
description: Sections that expand and collapse to the height of their content, without measuring it, with the right roles and states.
group: Recipes
order: 6
---

An accordion shows one answer at a time and lets the others wait. The difficulty is the height: it depends on the text, and CSS cannot animate to `auto` in every browser. A grid row can go from `0fr` to `1fr`, which is the same thing.

::demo[recipe-accordion]

:::tabs Code

:::tab Component

::source{file="src/docs-snippets/recipes/accordion.ts" region="recipe-accordion" title="accordion.ts"}

:::tab Styles

::source{file="src/docs-snippets/recipes/accordion.css" region="recipe-accordion" title="accordion.css"}

:::

## How it works

- `gridTemplateRows: ['0fr', '1fr']` animates the row. The `.clip` element needs `min-height: 0` and `overflow: hidden`, or the row cannot be smaller than its text.
- Put the padding inside `.clip`, not on `.content`: padding on the row would leave a gap when it is closed.
- `*movePresence` removes the closed answer from the page, so it is not in the tab order or in the accessibility tree.
- The height moves the content below it, which costs layout on each frame. It is fine for a few paragraphs; do not do it with a long list inside.

To let several sections stay open, keep a set of ids instead of one.

## Focus and keyboard

Each title is a button inside a heading, so it works with Tab, Enter and Space and appears in the list of headings. Use the heading level that fits your page. `aria-expanded` says whether it is open and `aria-controls` points to its answer. The focus stays on the button.

## With reduced motion

The answer appears at its full height and only fades.
