---
title: Choose an API
description: One default for entrances, exits and state, when to choose something else, and which directives play once versus follow state.
group: Concepts
order: 20
---

## Start with these three

Several APIs overlap on purpose. If you have no reason to choose another, use the default:

| You want                            | Default                       | Choose something else when                                     |
| ----------------------------------- | ----------------------------- | -------------------------------------------------------------- |
| An element to animate **in**        | `moveEnter`                   | It should wait until it is on screen: `moveInView`             |
| An element to animate **out**       | `*movePresence` + `moveLeave` | It is an item of a keyed list: `*movePresenceFor`              |
| An element to follow your **state** | `[moveAnimation]`             | The states have names or a subtree shares them: `moveVariants` |

```html title=default-path.html
<aside *movePresence="open()" moveEnter="fade-up" moveLeave="fade-down">
  <div [moveAnimation]="{ initial: { scale: 1 }, animate: { scale: selected() ? 1.04 : 1 } }">
    Card
  </div>
</aside>
```

`[move]` and `moveAnimate` are a shorter way to write an entrance and its exit with one attribute. They do nothing the defaults cannot do, so use them if you like the shape, not because you have to.

## The one rule that prevents most bugs

**One-shot** directives describe a single entrance or exit. They play once and ignore later input changes. **Reactive** directives follow their inputs: change the bound value and the element animates. If an animation "does nothing" after a signal changes, you are probably using a one-shot API for a state change.

| API                                               | Behaviour  | Use it for                                                      | Status       | Prefer it over                            |
| ------------------------------------------------- | ---------- | --------------------------------------------------------------- | ------------ | ----------------------------------------- |
| `move` / `moveAnimate`                            | One-shot   | Preset or keyframe entrance                                     | Stable       | CSS when you need coordination            |
| `moveAnimation`                                   | Reactive   | initial / animate / exit state objects; animate follows signals | Stable       | `moveAnimate` for state changes           |
| `moveEnter` / `moveLeave`                         | One-shot   | Explicit enter or exit effect                                   | Stable       | `moveAnimate` when only enter is needed   |
| `moveVariants`                                    | Reactive   | Named states, shared by a subtree, stagger children             | Stable       | `moveAnimation` for many named states     |
| `moveStagger`                                     | Context    | DOM-order delays for siblings                                   | Stable       | Hand-written delays                       |
| `movePresence` / `movePresenceFor`                | Reactive   | Keep views mounted until leave animations finish                | Stable       | Plain `@if` / `@for` for animated removal |
| `moveTarget` / `moveTrigger`                      | Reactive   | Boolean forward/reverse; imperative handle                      | Experimental | `moveVariants` or `MoveAnimator`          |
| `MoveAnimator`                                    | Imperative | Animate by element reference from code                          | Stable       | Raw `element.animate()`                   |
| [`injectMotionScope`](/docs/guides/orchestration) | Imperative | Multi-stage flows that must stop when obsolete                  | Experimental | Hand-written cancel flags                 |
| `moveValue` / `moveTransform` / `moveSpringValue` | Value      | Signals that derive continuous motion                           | Stable       | Manual `requestAnimationFrame` loops      |

## The alternatives, and where they overlap

### `move` / `moveAnimate` vs `moveAnimation`

[[api:MoveAnimateDirective]] (`[move]`, `[moveAnimate]`) takes a preset name or keyframe pairs and plays _once_. [[api:MoveAnimationDirective]] takes single-value `initial`, `animate` and `exit` states and _follows_ `animate` as it changes — it compares the state by value, so an object literal in the template does not replay on every change-detection pass. Only properties present in both `initial` and `animate` are animated.

```html title=one-shot-vs-reactive.html
<!-- One-shot: plays when the element is created, ignores 'open' afterwards -->
<div moveAnimate="fade-up">Card</div>

<!-- Reactive: animates to the new target whenever 'open()' changes -->
<div
  [moveAnimation]="{
    initial: { opacity: 0.6, scale: 0.98 },
    animate: open() ? { opacity: 1, scale: 1 } : { opacity: 0.6, scale: 0.98 }
  }"
>
  Card
</div>
```

### `moveVariants` vs `moveAnimation`

Use [[api:MoveVariantsDirective]] when states have names, a subtree shares the active variant, or you want `staggerChildren` / `delayChildren`. Use `moveAnimation` for a single element with a computed target. On the same host, `moveVariants` takes over: set the state with `moveVariant` (or the permanent alias `moveActiveVariant`), not `moveAnimate`. See [Reactive animation and variants](/docs/guides/variants).

### `moveEnter` / `moveLeave` vs presence

`moveLeave` alone cannot delay removal of an element that `@if` destroys — the node is gone before the directive can run. Pair it with `*movePresence` (a view) or use `*movePresenceFor` (a keyed list, which also owns reorders and revival). See [Presence](/docs/guides/presence).

```html title=presence.html
<!-- Wrong: the node is removed before moveLeave can run -->
@if (open()) {
<aside moveLeave="fade-down">Panel</aside>
}

<!-- Right: presence keeps the view until the leave animation finishes -->
<ng-container *movePresence="open()">
  <aside moveEnter="fade-up" moveLeave="fade-down">Panel</aside>
</ng-container>
```

### `moveTarget` / `moveTrigger` vs the rest

Both are **experimental**. [[api:MoveTargetDirective]] plays forward when a boolean is true and reverses when it becomes false; [[api:MoveTriggerDirective]] resets or exposes an imperative handle. For stable code prefer `moveVariants` (shared ancestor) or `MoveAnimator` (any element).

### `MoveAnimator` vs `moveValue` / `moveTransform` / `moveSpringValue`

[[api:MoveAnimator]] runs finite animations on elements you hold references to (click handlers, services). [[api:moveValue]], [[api:moveTransform]] and [[api:moveSpringValue]] are signals: the value is the source of truth and you bind it in the template, which suits continuous inputs like pointer position. See [Motion values and imperative animation](/docs/guides/signals).

```ts title=values.ts
import { moveValue, moveTransform } from 'angular-movement';

const progress = moveValue(0); // WritableSignal<number>
const opacity = moveTransform(progress, [0, 1], [0.4, 1]); // Signal<number>
```

## Rule of thumb

1. Plays once when created? `moveEnter`.
2. Follows a signal on one element? `[moveAnimation]`.
3. Named states shared by a subtree? `moveVariants`.
4. Needs to stay mounted while leaving? `*movePresence` / `*movePresenceFor`.
5. Driven by an event handler? `MoveAnimator`.
6. Driven by a continuous number? `moveValue` and friends.

Full inputs are in the [API reference](/docs/reference); stability guarantees are summarised in the [API overview and stability](/docs/api) page.
