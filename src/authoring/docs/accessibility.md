---
title: Accessibility and troubleshooting
description: How Movement treats reduced motion, SSR and hydration, and what to check when an animation does not behave.
group: Concepts
order: 24
---

## Reduced motion

When the operating system asks for reduced motion, directives skip the animation and apply the final styles. You can also turn motion off globally with `provideMovement({ disabled: true })` or per element with `moveDisabled`. A finite animation decides when it starts, so toggling the OS setting while it plays affects the next one. Motion with no end of its own reacts at once: loops, scroll-linked and parallax effects stop and resume with the setting, and a moving `moveSpringValue` lands on its target (loops, scroll and parallax after 1.8.0).

> [!IMPORTANT]
> Reduced motion removes _motion_, not feedback. Keep state changes visible (colour, opacity) and never rely on an animation to communicate information that is not otherwise available.

The layers, strongest first — the OS preference always wins, and you only configure the other two when your app has its own reason to:

1. **OS `prefers-reduced-motion` — automatic.** Every directive and `MoveAnimator` jump straight to the end state, including scroll-linked and parallax motion.
2. **`provideMovement({ disabled: true })` — an app kill switch.** For app-owned reasons: a user setting, visual-regression tests. It reaches every directive, `MoveAnimator`, motion values and smooth scrolling, `moveDisabled="false"` does not undo it, and content that would wait to be seen (`moveInView`, `moveText`) is visible from the start.
3. **`moveDisabled` / `disabled` — one animation.** Per element or per `animate()` call.

::source{file="src/docs-snippets/patterns.ts" region="patterns-reduced-config" title="app.config.ts"}

Avoid a starting style that only an animation undoes (`.card { opacity: 0 }`): users with reduced motion would never see the element.

If an instant jump loses context, opt in to a fade: `provideMovement({ reducedMotion: 'fade' })` turns entrance and exit animations into a 150 ms opacity change, with movement applied instantly. Hover, tap, focus, drag, scroll, loops and text stay instant, and so does `disabled: true`.

## SSR and hydration

- The server renders your HTML as written; animation APIs are no-ops on the server.
- Movement does not hide content before hydration, so an entrance on content that is already visible makes it disappear and enter again once the app has booted. Use a [CSS animation](/docs/get-started#3-import-the-directive-each-component-uses) for content above the fold.
- `provideMovement({ hydratedEntrances: 'skip' })` leaves what the server already painted as it is, for the whole application. `moveInView` and `moveText` still enter when they are further down the page, and what the client creates later enters as usual.
- Content below the fold is a good fit for `moveInView`.
- When the same element must animate later, turn its first entrance off with `moveDisabled`, as the carousel in the [presence guide](/docs/guides/presence) does.

## Keyboard and focus

- Animating an element does not change its focusability. Do not animate focusable elements out with `pointer-events` alone.
- Presence keeps an element in the DOM while it leaves. Focus inside a leaving panel stays there until removal; move focus yourself (for example back to the trigger) when you close a dialog.
- `moveSmoothScroll` is experimental and changes how wheel and touch scrolling feel; prefer native scrolling.

`moveWhileTap` gives the same press feedback from the keyboard: Enter or Space on a button, Enter on a link.

## Troubleshooting

| Symptom                                           | Likely cause and fix                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Nothing animates after a signal changes           | You are probably using a one-shot API (`moveAnimate`, `moveEnter`, `moveInView`). Use `[moveAnimation]`, `moveVariants` or `MoveAnimator`. |
| `moveLeave` never plays when an `@if` turns false | The view is destroyed before the directive can run. Wrap it in `*movePresence`, or use `*movePresenceFor` for lists.                       |
| Duration looks 1000× too fast                     | Numbers are milliseconds. `0.3` means 0.3ms; write `"0.3s"` or `300`.                                                                      |
| No animation in tests or on the server            | Where the Web Animations API is unavailable (server rendering, jsdom) final styles are applied without animating.                          |

## Transform units

| Properties                             | A number means | Strings accepted                                                             |
| -------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| `x`, `y`                               | px             | any CSS length or percentage, `calc()`, `min()`, `max()`, `clamp()`, `var()` |
| `blur`                                 | px             | any CSS length, `calc()` and friends (no percentages)                        |
| `rotate`, `rotateX`, `rotateY`         | degrees        | `deg`, `rad`, `turn`, `grad`, `calc()` and friends                           |
| `scale`, `scaleX`, `scaleY`, `opacity` | a factor       | unitless or percentage, `calc()` and friends                                 |

A unitless string (`'10'`) means the same as the number. Different units are combined with CSS
`calc()` when a value has to be computed between them (springs). Anything else is reported in
development and replaced by the neutral value, so a keyframe never contains `NaN`. A `var()` or
`calc()` in `scale` or `rotate` is not folded into an element's existing inline `transform`.

String values for `x` and `y` need version 1.7.0 or later.

`moveTransform` reads the same CSS numbers in string output ranges: `'.5rem'`, `'+4px'`, `'-.25em'` and
`'1e2px'` interpolate (after 1.8.0; before it, only plain forms such as `'0.5rem'` did). Both ends need
the same unit, zero included: write `'0px'`, not `'0'`.

## Animated text

`moveText` with `moveTextSplit="chars"` animates user-perceived characters (grapheme clusters, via
`Intl.Segmenter`): joined emoji, skin tones, flags and combining accents stay whole. Where
`Intl.Segmenter` is missing it animates whole words rather than splitting characters apart. The
server renders the text unsplit. Everything visible sits in one `aria-hidden` container, and the text stays exposed
once: as `aria-label` on hosts that may be named (headings, buttons, links, elements with a nameable
`role`), and as a visually hidden copy everywhere else: on generic hosts such as `<p>` or `<span>`,
where ARIA does not allow a name, on grouping roles such as `region`, and on any host you named
yourself with `aria-label` or `aria-labelledby`. Your name is kept, and the text stays readable behind
it (after 1.8.0; before it, a named `<p>` or `<span>` lost its text). When the directive is destroyed
the host gets its original nodes back.

CI compares each of these hosts with the same element without `moveText` in the Chromium, Firefox and
WebKit accessibility trees. That is not a screen reader test: none has been run.

## Timing units

A bare number is always milliseconds. Use a string to state the unit explicitly; in development a suspicious value such as `0.08` logs a hint (`Did you mean "80ms" or "0.08s"?`).

::source{file="src/docs-snippets/patterns.ts" region="patterns-timing" title="timing.ts"}

**Related:** [Patterns](/docs/patterns) · [Choose the right tool](/docs/choose-a-tool)
