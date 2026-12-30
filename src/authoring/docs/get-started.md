---
title: Get started
description: Install Angular Movement, optionally configure it once, and animate your first element.
group: Start here
order: 2
---

Angular Movement supports Angular `^21.2.0 || ^22.0.0` and works with standalone components, zoneless change detection and server rendering.

## 1. Install the package

:::tabs Package manager

:::tab pnpm

```bash
pnpm add angular-movement
```

:::tab npm

```bash
npm install angular-movement
```

:::tab yarn

```bash
yarn add angular-movement
```

:::

## 2. Optionally register the provider

The defaults are fine for most apps. Use [[api:provideMovement]] to override durations or easings once, for the whole application. Numbers are milliseconds.

::source{file="src/docs-snippets/get-started.ts" region="get-started-config" title="app.config.ts"}

## 3. Import the directive each component uses

Every directive is standalone, so there is nothing else to register. [[api:MoveEnterDirective]] is the one used here. Everything is imported from `angular-movement`:

::source{file="src/docs-snippets/get-started.ts" region="get-started-imports" title="imports"}

::source{file="src/docs-snippets/get-started.ts" region="get-started-component" title="welcome.ts"}

> [!NOTE]
> That is the whole setup: no triggers to declare and no state to manage. The element animates when Angular creates it.

To try it without installing anything, [open the example in StackBlitz](https://stackblitz.com/github/Andersseen/angular-movement/tree/main/examples/stackblitz?file=src%2Fmain.ts): a small list, with the published package, that you can edit.

> [!WARNING]
> **With server rendering, do not use this on content that is visible at first.** The browser shows the server's HTML, and when Angular starts the element disappears and enters again. For a heading or anything else above the fold, use a CSS animation: it runs once, on the first paint, and hydration does not restart it. Or set `provideMovement({ hydratedEntrances: 'skip' })` so [no entrance repeats what the server painted](/docs/accessibility#ssr-and-hydration).

```css title="styles.css"
@media (prefers-reduced-motion: no-preference) {
  .hero-title {
    animation: hero-title-in 300ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
  }
}

@keyframes hero-title-in {
  from {
    opacity: 0;
    translate: 0 24px;
  }
}
```

## Try it

Change the settings of the real `moveEnter` directive. Because `moveEnter` plays once when its element is created, each change recreates the element so you can watch the new settings play.

::playground[enter]

## Next steps

- [Animate on enter and leave](/docs/guides/enter) explains lifecycle, timing and presence for exits.
- [Choose an API](/docs/api-selection) separates the one-shot directives from the reactive ones.
- [Accessibility and troubleshooting](/docs/accessibility) covers reduced motion, SSR and the usual surprises.
- Prefer a hands-on tour? Open the [full `moveEnter` playground](/demos/enter).
- [Recipes](/docs/recipes/dialog): a dialog, a drawer, an accordion, toasts and a list, complete and ready to copy.

## Which version this site describes

npm serves the latest release. This site is built from the repository's `main` branch, so it can describe a fix that is merged but not released yet; the text then says "after" the last version without it. The [changelog](https://github.com/Andersseen/angular-movement/blob/main/CHANGELOG.md) lists what each release contains, and `npm view angular-movement version` prints the published one.
