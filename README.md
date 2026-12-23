<div align="center">

<img src=".github/assets/logo.svg" width="84" alt="Angular Movement logo" />

# Angular Movement

### Motion for Angular that follows your state.

Declarative directives for **Angular 21 and 22** on the browser's Web Animations API: entrances,
exits, gestures, variants, scroll and signals. SSR-safe, zoneless-ready, no `@angular/animations`.

<br/>

[![CI](https://img.shields.io/github/actions/workflow/status/Andersseen/angular-movement/ci.yml?branch=main&style=flat-square&label=CI&labelColor=0d0b1a)](https://github.com/Andersseen/angular-movement/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/angular-movement?style=flat-square&color=6533FF&labelColor=0d0b1a&label=npm)](https://www.npmjs.com/package/angular-movement)
[![npm downloads](https://img.shields.io/npm/dm/angular-movement?style=flat-square&color=6533FF&labelColor=0d0b1a)](https://www.npmjs.com/package/angular-movement)
[![bundle size](https://img.shields.io/bundlephobia/minzip/angular-movement?style=flat-square&labelColor=0d0b1a&label=min%2Bgzip)](https://bundlephobia.com/package/angular-movement)
[![Angular](https://img.shields.io/badge/Angular-21%20%7C%2022-DD0031?style=flat-square&logo=angular&logoColor=white&labelColor=0d0b1a)](https://angular.dev)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square&labelColor=0d0b1a)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-6533FF?style=flat-square&labelColor=0d0b1a)](CONTRIBUTING.md)
[![GitHub stars](https://img.shields.io/github/stars/Andersseen/angular-movement?style=flat-square&logo=github&color=6533FF&labelColor=0d0b1a)](https://github.com/Andersseen/angular-movement/stargazers)

<p>
  <a href="https://angular-movement.andersseen.dev"><b>🌐 Live Demo</b></a>
  &nbsp;·&nbsp;
  <a href="https://angular-movement.andersseen.dev/docs"><b>📚 Docs</b></a>
  &nbsp;·&nbsp;
  <a href="https://angular-movement.andersseen.dev/docs/reference"><b>🧩 API reference</b></a>
  &nbsp;·&nbsp;
  <a href="https://angular-movement.andersseen.dev/demos"><b>🎛️ Motion lab</b></a>
  &nbsp;·&nbsp;
  <a href="https://angular-movement.andersseen.dev/docs/mcp"><b>🤖 AI / MCP</b></a>
  &nbsp;·&nbsp;
  <a href="https://www.npmjs.com/package/angular-movement"><b>📦 npm</b></a>
  &nbsp;·&nbsp;
  <a href="ROADMAP.md"><b>🗺️ Roadmap</b></a>
</p>

<a href="https://angular-movement.andersseen.dev">
  <img src=".github/assets/hero.png" alt="The Angular Movement home page: Motion for Angular that follows your state" width="880" />
</a>

</div>

---

```html
<h2 moveEnter="fade-up">Hello movement</h2>
<button moveWhileHover="lift" moveWhileTap="press">Hover or press me</button>
```

- **Enter, leave and lists.** An element stays in the page until its exit has finished, for one view
  or a keyed list.
- **State.** Named variants, computed targets and motion values that read Angular signals.
- **Interaction.** Hover, tap, focus, in-view, scroll-linked motion, drag.
- **Your own frames.** Named presets, custom keyframes, springs, SVG path drawing.
- **Small.** One directive adds about 12 kB gzipped to an application, and unused directives are
  tree-shaken. CI fails above 13.4 kB.
- **Accessible.** `prefers-reduced-motion` is honoured without configuration.

Not every animation needs a library: [choose the right tool](https://angular-movement.andersseen.dev/docs/choose-a-tool).

## 🚀 Quick start

```bash
npm install angular-movement
# or: pnpm add angular-movement · yarn add angular-movement
```

> **Peer dependencies:** `@angular/core` and `@angular/common` — `^21.2.0 || ^22.0.0`.
> Every supported major is compiled against the packed package in CI (`pnpm validate:consumer`).

Import the directives a component uses, and write the attribute:

```ts
import { Component } from '@angular/core';
import { MoveAnimateDirective, MoveHoverDirective, MoveTapDirective } from 'angular-movement';

@Component({
  selector: 'app-demo-card',
  imports: [MoveAnimateDirective, MoveHoverDirective, MoveTapDirective],
  template: `
    <h2 move="fade-up">Hello movement</h2>
    <button moveWhileHover="lift" moveWhileTap="press">Hover or press me</button>
  `,
})
export class DemoCardComponent {}
```

Global defaults are optional:

```ts
import { ApplicationConfig } from '@angular/core';
import { provideMovement } from 'angular-movement';

export const appConfig: ApplicationConfig = {
  providers: [provideMovement({ duration: '320ms', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })],
};
```

The [get-started guide](https://angular-movement.andersseen.dev/docs/get-started) covers the provider,
server rendering and the first component step by step.

## 🧭 Common patterns

Reveal a card when it scrolls into view, and lift it on hover:

```html
<article moveInView="fade-up" moveWhileHover="lift">…</article>
```

Stagger a grid:

```html
<ul moveStagger moveStaggerStep="80ms">
  @for (item of items(); track item.id) {
  <li moveInView="fade-up">{{ item.label }}</li>
  }
</ul>
```

Let a panel finish leaving. A plain `@if` removes the element at once, so nothing is left to animate:

```html
<aside *movePresence="open()" moveEnter="fade-left" moveLeave="fade-right">Panel</aside>
```

The same for a keyed list:

```html
<div
  *movePresenceFor="let item of items(); trackBy: byId"
  moveEnter="fade-up"
  moveLeave="fade-down"
>
  {{ item.label }}
</div>
```

Animate between named states:

```html
<div
  [moveVariants]="{ idle: { scale: 1 }, active: { scale: 1.08 } }"
  [moveVariant]="isActive ? 'active' : 'idle'"
>
  Card
</div>
```

Link motion to scroll:

```html
<section [moveScroll]="{ opacity: [0, 1], y: [40, 0] }">Scroll-linked content</section>
```

Animate text by words or characters, readable by screen readers:

```html
<h2 moveText="fade-up">Interfaces that respond</h2>
```

Drive styles from signals:

```ts
import { Component, computed } from '@angular/core';
import { moveSpringValue, moveTransform, moveValue } from 'angular-movement';

@Component({ selector: 'app-card', template: `<div [style.transform]="transform()">Card</div>` })
export class CardComponent {
  progress = moveValue(0);
  x = moveSpringValue(moveTransform(this.progress, [0, 1], [0, 120]));
  transform = computed(() => `translateX(${this.x()}px)`);
}
```

## 📚 Documentation

| I want to…                                      | Read                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| Pick between similar directives                 | [Choose an API](https://angular-movement.andersseen.dev/docs/api-selection)        |
| Copy a common pattern                           | [Patterns](https://angular-movement.andersseen.dev/docs/patterns)                  |
| See every named preset                          | [Presets](https://angular-movement.andersseen.dev/docs/presets)                    |
| Animate exits and lists                         | [Presence](https://angular-movement.andersseen.dev/docs/guides/presence)           |
| Cancel or sequence several steps (experimental) | [Orchestration](https://angular-movement.andersseen.dev/docs/guides/orchestration) |
| Know what reduced motion, SSR and text do       | [Accessibility](https://angular-movement.andersseen.dev/docs/accessibility)        |
| Move from `@angular/animations`                 | [Migration](https://angular-movement.andersseen.dev/docs/migration)                |
| Look up an input, output or type                | [API reference](https://angular-movement.andersseen.dev/docs/reference)            |
| Read it all offline                             | [Library README](projects/movement/README.md), the one shipped on npm              |

<div align="center">
  <a href="https://angular-movement.andersseen.dev/demos">
    <img src=".github/assets/demos.png" alt="The motion lab: a live preview, its controls and the code to copy" width="820" />
  </a>
</div>

The [motion lab](https://angular-movement.andersseen.dev/demos) has 25 playgrounds with a live
preview, controls and the code to copy.

## 🤖 Built for AI coding agents

`npx angular-movement-mcp init` adds an [MCP server](projects/movement-mcp) and a usage skill to your
repository, so an agent looks up the real directives instead of guessing
([setup guide](https://angular-movement.andersseen.dev/docs/mcp)). There is also an
[`llms.txt`](https://angular-movement.andersseen.dev/llms.txt).

## 🧪 API stability

Stable APIs follow semantic versioning. Experimental ones (`moveLayout`, `moveDrag`,
`moveSmoothScroll`, `moveTarget`, `moveTrigger`, `injectMotionScope`) may change or be removed in any
`1.x` minor, always under a `Changed (experimental)` heading in the [changelog](CHANGELOG.md). Every
public declaration carries a `@stability` tag, so your editor shows it.

`MOVEMENT_DIRECTIVES` spreads everything, experimental directives included; use
`MOVEMENT_STABLE_DIRECTIVES` for the stable set only. The full table and which inputs are reactive are
in the [API overview](https://angular-movement.andersseen.dev/docs/api).

## 🏗️ Repository structure

This is a **pnpm monorepo**:

| Path                                                     | What                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [`projects/movement`](projects/movement)                 | The publishable npm library (`angular-movement`)                                     |
| [`src`](src)                                             | Demo & documentation site — [AnalogJS](https://analogjs.org/) (Vite + SSR, zoneless) |
| [`projects/movement-mcp`](projects/movement-mcp)         | MCP server + skill for coding agents                                                 |
| [`projects/movement-migrate`](projects/movement-migrate) | Read-only legacy-animation assessment (prototype, unpublished)                       |

The demo site imports the library via a Vite path alias, so library changes are reflected live
without a build step.

```bash
pnpm dev            # run the demo site
pnpm test           # library unit tests (Vitest)
ng build movement   # build the library → dist/movement
pnpm build          # build the demo site (client + SSR)
```

Every push to `main` deploys the site to Cloudflare Pages. What CI checks on a pull request is in
[`ci.yml`](.github/workflows/ci.yml).

## 🤝 Contributing

Contributions are welcome through issues and pull requests. When proposing changes, include a
problem statement, any public-API impact, and tests or demo updates for new behavior.

- 📋 [Contributing guide](CONTRIBUTING.md)
- 🤝 [Code of conduct](CODE_OF_CONDUCT.md)
- 🔒 [Security policy](SECURITY.md)
- 🗺️ [Roadmap](ROADMAP.md)
- ✅ [Release checklist](RELEASE_CHECKLIST.md)
- 🚀 [How releases work](docs/RELEASING.md) — automated Release PR, npm trusted publishing, recovery

## 📄 License

[MIT](LICENSE) © [Andersseen](https://github.com/Andersseen)

<div align="center"><sub>Built with Angular, AnalogJS & the Web Animations API.</sub></div>
