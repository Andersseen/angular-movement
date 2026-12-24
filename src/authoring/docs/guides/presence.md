---
title: 'Presence: animate things leaving'
description: Keep a view or a keyed list row mounted until its leave animation finishes, including nested children and rows that return mid-exit.
group: Guides
order: 13
---

A leave animation needs an element to still exist. `@if` and `@for` remove nodes synchronously, so by the time `moveLeave` could run, the node is gone — the directive is not broken, there is simply nothing left. Presence directives own the lifetime instead: they hold the view, wait for every registered leave animation, and only then let Angular remove it.

## A single view: `*movePresence`

::source{file="src/docs-snippets/presence.ts" region="presence-view" title="panel.ts"}

[[api:MovePresenceDirective]] waits for **all** descendants that registered a leave animation, including nested ones.

::playground[presence]

Toggle the panel with the control or the button in the preview. [Open the full presence playground](/demos/presence).

## A keyed list: `*movePresenceFor`

[[api:MovePresenceForDirective]] is the list counterpart: each row stays mounted while it leaves, and a row that returns mid-exit is revived instead of duplicated.

::source{file="src/docs-snippets/presence.ts" region="presence-list" title="rows.ts"}

> [!IMPORTANT]
> Track by a **stable identity**, never by index. With `track $index` Angular reuses DOM nodes, so reordering does not replay enter animations and exit animations attach to the wrong row.

Plain `@for (row of rows(); track row.id)` is still right when rows never need an exit animation.

## Opening and closing halfway

Closing something that is still entering starts its leave animation from what is on screen. Showing it again before it is removed takes it back to rest from there, with the duration and easing (or spring) it was leaving with, and its inline styles end as they were. The same holds for `moveLeave`, `[move]`, `[moveAnimation]` and `moveVariants`, in views and in lists.

## Focus while something leaves

What is leaving is still painted, but it is already closed for the visitor: both directives mark it `inert` until it is removed or shown again, so it takes no focus, clicks or keys and screen readers skip it.

If focus was inside, the browser drops it when closing starts. Move it yourself in the same handler that closes, normally back to the control that opened the panel.

## Skip the entrance after hydration, keep the exit

Content rendered on the server is already visible on the first paint, so fading it in again after hydration looks like a flicker. `provideMovement({ hydratedEntrances: 'skip' })` turns that entrance off for everything the server rendered. For a single element, disable the entrance until something actually changes. `moveDisabled` is read **when the element leaves**, not only when it entered, so the server-rendered item still plays its exit once it is replaced:

::source{file="src/docs-snippets/presence.ts" region="presence-hydration" title="carousel.ts"}

The same holds for `moveLeave`, `[moveAnimation]`'s `exit` and `moveExitVariant`: a leave uses `moveDisabled` (and `prefers-reduced-motion`) as they are at the moment the element leaves.

## Exit variants

With `moveVariants`, `moveExitVariant` names the variant that plays inside `*movePresence` before removal. With `[moveAnimation]`, use its `exit` state.

**Related:** [`movePresence` playground](/demos/presence) · [`movePresenceFor` playground](/demos/presence-list) · [`moveLeave` playground](/demos/leave)
