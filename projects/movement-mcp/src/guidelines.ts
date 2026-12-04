import type { Guideline } from './types.js';

/**
 * Conventions an agent cannot derive from selectors and input names alone — each one a mistake
 * found in real apps that consume angular-movement (spec 014's consumer audit). Kept short on
 * purpose: this is served verbatim to agents.
 */
export const GUIDELINES: Guideline[] = [
  {
    topic: 'imports',
    rule: 'Import the directives a component uses (usually one to three). Do not use MOVEMENT_DIRECTIVES for a component that uses a few directives — it pulls in all 21, experimental ones included.',
    example: `imports: [MoveHoverDirective, MoveTapDirective]`,
  },
  {
    topic: 'timing units',
    rule: 'Every duration, delay and stagger takes a MoveTime: a number is ALWAYS milliseconds; a string states its unit ("80ms", "0.08s"). [moveStaggerStep]="0.08" means 0.08 milliseconds, not seconds. Prefer unit strings on static attributes.',
    example: `<ul moveStagger moveStaggerStep="80ms">…</ul>`,
  },
  {
    topic: 'interaction presets',
    rule: 'Use the lift preset for hover and press for tap instead of hand-written literals. They animate different channels (translate vs scale) so they compose on one element. Tap keyframes should have two values: a three-value tap like { scale: [1, 0.97, 1] } replays on release.',
    example: `<button moveWhileHover="lift" moveWhileTap="press">Save</button>`,
  },
  {
    topic: 'touch',
    rule: 'moveWhileHover responds to mouse and pen only — touch never triggers hover. For touch feedback add moveWhileTap. Neither calls preventDefault(), so they are safe on links and scrollable content.',
  },
  {
    topic: 'reduced motion',
    rule: 'prefers-reduced-motion is honoured automatically. Do not query matchMedia and pass it to provideMovement({ disabled }). disabled is an app-level kill switch; moveDisabled disables one element. Nothing needs disabling for SSR — directives are no-ops on the server.',
    example: `provideMovement({ duration: '320ms', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })`,
  },
  {
    topic: 'imperative animation',
    rule: 'From TypeScript use MoveAnimator (inject(MoveAnimator)): animate(target, keyframes, options) accepts an Element or ElementRef; set() commits a state instantly; clear() removes inline styles. Do not create a template element with moveTrigger just to get an imperative handle. moveTarget/moveTrigger are experimental and meant for declarative trigger relationships.',
    example: `await this.#animator.animate(this.panel(), { opacity: [0, 1] }, { duration: '200ms' })?.finished;`,
  },
  {
    topic: 'cancellation',
    rule: 'AnimationControls.finished and moveTrigger.play() always resolve, never reject — including on cancel. No try/catch is needed around await.',
  },
  {
    topic: 'orchestration',
    rule: 'Experimental. For several stages that must stop when obsolete use injectMotionScope() in an injection context: scope.run(async (m) => …) with await for sequence, Promise.all for parallel, m.stagger, m.delay and m.wait(promise) for application work. A new run supersedes the previous one; destroy cancels. run() resolves { status: completed | cancelled | failed } and never rejects. Do not write destroyed flags or generation counters around animator.finished.',
    example: `await this.#motion.run(async (m) => { await m.animate(this.panel(), { opacity: [0, 1] }); await m.stagger(this.cards(), { y: [8, 0] }, { each: 40 }); });`,
  },
  {
    topic: 'view transitions',
    rule: 'Animate View Transition pseudo-elements with MoveAnimator and the pseudoElement option instead of raw element.animate(). It is skipped under reduced motion and a no-op where unsupported.',
    example: `animator.animate(document.documentElement, { clipPath: [from, to] }, { duration: '520ms', pseudoElement: '::view-transition-new(root)' })`,
  },
  {
    topic: 'keyframes',
    rule: 'Keyframes are value arrays ({ opacity: [0, 1] }), except [moveAnimation] states which are single values. Any CSS property WAAPI can animate passes through (clipPath, filter, borderRadius, …).',
  },
  {
    topic: 'transform units',
    rule: 'Numbers mean px for x, y and blur, degrees for rotate, and a factor for scale and opacity. x and y also accept CSS lengths, percentages and calc()/var(); rotate accepts deg, rad, turn and grad. Unsupported strings are warned about in development and replaced by the neutral value. String x/y values need angular-movement 1.7.0 or later.',
    example: `<div [moveLoop]="{ x: ['0%', '-50%'] }">…</div>`,
  },
  {
    topic: 'text splitting',
    rule: "moveText with moveTextSplit 'chars' animates grapheme clusters (emoji, flags and combining accents stay whole; angular-movement 1.7.0 or later). Its content must be static text. Prefer headings or other elements that may carry an accessible name, because the split text is exposed through aria-label.",
  },
  {
    topic: 'one-shot vs reactive',
    rule: 'moveAnimate / [move], moveEnter, moveLeave and moveInView play once and ignore later input changes. To animate when a signal changes use [moveAnimation] (animate follows its value), moveVariants + moveVariant, or MoveAnimator. On a host that has moveVariants set the state with moveVariant (or the alias moveActiveVariant) — moveAnimate is ignored there.',
    example: `<div [moveAnimation]="{ initial: { opacity: 0.6 }, animate: { opacity: open() ? 1 : 0.6 } }">…</div>`,
  },
  {
    topic: 'leave and presence',
    rule: 'moveLeave on an element that @if / @for destroys never plays — the view is gone before the directive runs. Wrap it in *movePresence (a view) or use *movePresenceFor with a stable trackBy (a keyed list).',
    example: `<ng-container *movePresence="open()"><aside moveEnter="fade-up" moveLeave="fade-down">…</aside></ng-container>`,
  },
  {
    topic: 'first paint',
    rule: 'The library runs after hydration. An above-the-fold entrance that must animate at first paint belongs in CSS; do not hide content in CSS expecting a directive to reveal it.',
  },
];
