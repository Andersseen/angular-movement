import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  PLATFORM_ID,
  Renderer2,
} from '@angular/core';
import { MoveKeyframes, MovePreset, MoveSpring } from '../presets/presets.types';
import { MOVEMENT_CONFIG } from '../tokens/movement.tokens';
import {
  applyInitialStyles,
  clearInitialStyles,
  optionalBooleanAttribute,
  prefersReducedMotion,
  resolveMovementConfig,
  resolveMoveFrames,
} from './move-animation.utils';
import { optionalTimeAttribute, timeAttribute } from '../move-time';
import { AnimationEngine } from '../engines/animation-engine.service';
import { isOnScreen, skipsEntrance } from '../engines/server-elements';
import { AnimationControls } from '../engines/animation-controls';
import { splitGraphemes } from './split-graphemes';

/**
 * Splits the host's text content into animated spans/words. The directive owns and replaces the
 * host's children, so its text content must be static — do not also bind interpolated content
 * inside the same element, since re-splitting on an input change and Angular's own text
 * reconciliation would fight over the same nodes.
 *
 * Stable API — covered by semantic-versioning guarantees.
 *
 * @stability stable
 */
@Directive({
  selector: '[moveText]',
})
export class MoveTextDirective implements OnDestroy {
  /** A preset or keyframes; the bare attribute (`<h2 moveText>`) means the default `fade-up`. */
  readonly moveText = input<MovePreset | MoveKeyframes, MovePreset | MoveKeyframes | ''>(
    'fade-up',
    { transform: (value) => (value === '' ? 'fade-up' : value) },
  );
  readonly moveTextSplit = input<'chars' | 'words'>('chars');
  readonly moveTextStagger = input<number, unknown>(30, {
    transform: timeAttribute('moveTextStagger', 30),
  });

  readonly moveDuration = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveDuration'),
  });
  readonly moveEasing = input<string | undefined>(undefined);
  readonly moveDelay = input<number | undefined, unknown>(undefined, {
    transform: optionalTimeAttribute('moveDelay'),
  });
  readonly moveDisabled = input<boolean | undefined, unknown>(undefined, {
    transform: optionalBooleanAttribute,
  });
  readonly moveSpring = input<MoveSpring | undefined>(undefined);

  readonly #defaults = inject(MOVEMENT_CONFIG);
  readonly #documentRef = inject(DOCUMENT);
  readonly #platformId = inject(PLATFORM_ID);
  readonly #host = inject(ElementRef<HTMLElement>);
  readonly #engine = inject(AnimationEngine);
  readonly #renderer = inject(Renderer2);

  #players: AnimationControls[] = [];
  #spans: HTMLElement[] = [];
  #observer: IntersectionObserver | null = null;
  #frames: MoveKeyframes | null = null;
  /** The host's own nodes while the split replaces them; put back as they were on reset. */
  #original: Node[] | null = null;
  /** Whether this directive set the host's `aria-label` (and so must remove it on reset). */
  #ownsLabel = false;
  #destroyed = false;
  /** Painted by the server and not looked at yet: the text stays whole until it is. */
  #painted = skipsEntrance(this.#defaults, this.#host.nativeElement);

  constructor() {
    effect(() => {
      // React to input changes (and initial values).
      const presetOrFrames = this.moveText();
      this.moveTextSplit();
      const duration = this.moveDuration();
      const easing = this.moveEasing();
      const delay = this.moveDelay();
      const stagger = this.moveTextStagger();
      const spring = this.moveSpring();
      const disabled = this.moveDisabled();

      // Reading the inputs above is enough to re-run the effect when they change.
      // We defer the actual DOM work so Angular finishes rendering interpolated text.
      Promise.resolve().then(() => {
        // A destroy that lands in the same tick the effect fired must not let this continuation
        // create a new IntersectionObserver after ngOnDestroy already ran — nothing would ever
        // disconnect it.
        if (this.#destroyed) return;

        this.#reset();

        if (!isPlatformBrowser(this.#platformId) || disabled) return;

        if (!this.#painted) this.#splitText();

        const isReduced = prefersReducedMotion(this.#documentRef);
        if (isReduced) return;

        this.#frames = resolveMoveFrames(presetOrFrames, 'enter');
        if (!this.#painted) this.#hideUntilSeen(this.#frames);

        // Create player and animate only when visible
        this.#observer = new IntersectionObserver((entries) => {
          if (this.#painted) {
            this.#painted = false;
            if (isOnScreen(entries[0], null)) {
              this.#observer?.disconnect();
              return;
            }
            this.#splitText();
            this.#hideUntilSeen(this.#frames!);
          }
          if (entries[0].isIntersecting) {
            this.#playAll({ duration, easing, delay, stagger, spring, disabled });
            this.#observer?.disconnect();
          }
        });

        this.#observer.observe(this.#host.nativeElement);
      });
    });
  }

  /**
   * Applies the initial (invisible) state to each span directly — no player yet. Not under the kill
   * switch: nothing will animate, so text must never wait to be seen.
   */
  #hideUntilSeen(frames: MoveKeyframes): void {
    if (this.#defaults.disabled) return;
    for (const span of this.#spans) applyInitialStyles(span, frames);
  }

  #playAll(options: {
    duration: number | undefined;
    easing: string | undefined;
    delay: number | undefined;
    stagger: number;
    spring: MoveSpring | undefined;
    disabled: boolean | undefined;
  }): void {
    if (!this.#frames) return;

    const baseDelay = options.delay ?? 0;

    this.#spans.forEach((span, index) => {
      if (!this.#frames) return;

      const config = resolveMovementConfig(
        this.#defaults,
        {
          duration: options.duration,
          easing: options.easing,
          delay: baseDelay + index * options.stagger,
          disabled: options.disabled,
        },
        // The preference may have been turned on while the text waited to be seen.
        prefersReducedMotion(this.#documentRef),
      );

      // Clear inline styles so WAAPI can animate from the keyframe starting point
      clearInitialStyles(span);

      const player = this.#engine.play(span, this.#frames!, {
        config,
        spring: options.spring,
        // The engine keys off this flag, not `config.disabled` — a hardcoded `false` here would
        // silently ignore `MOVEMENT_CONFIG.disabled` (the app-wide kill switch).
        disabled: config.disabled,
      });

      if (player) {
        this.#players.push(player);
      }
    });
  }

  #splitText() {
    const el = this.#host.nativeElement;
    const text = (el.textContent ?? '').trim();
    if (!text) return;

    // Detach the author's nodes safely via Renderer2; #reset() puts the same ones back.
    this.#original = Array.from(el.childNodes as NodeListOf<Node>);
    this.#original.forEach((node) => this.#renderer.removeChild(el, node));
    this.#labelHost(el, text);

    // Everything visible, white space included, sits in one hidden container: Firefox with Orca reads
    // loose text nodes between hidden glyphs as the whole content of a heading, link or button.
    const visual = this.#renderer.createElement('span');
    this.#renderer.setAttribute(visual, 'aria-hidden', 'true');

    const chars = this.moveTextSplit() === 'chars' && splitGraphemes('') !== null;
    const breaksWords = chars && canBreakWords(this.#documentRef, el);
    for (const part of text.split(WHITE_SPACE)) {
      if (!part.trim() && !/[\u00a0\u202f]/.test(part)) {
        this.#renderer.appendChild(visual, this.#documentRef.createTextNode(part));
        continue;
      }
      // "Characters" are user-perceived characters: grapheme clusters, never code points.
      const graphemes = chars ? splitGraphemes(part) : null;
      if (!graphemes) {
        const word = this.#appendSpan(visual, part);
        // Lets an inherited `overflow-wrap` break a word wider than the line, as it would unsplit.
        this.#renderer.setStyle(word, 'max-width', '100%');
        this.#spans.push(word);
        continue;
      }
      // Graphemes are separate boxes a line can break between, so each word keeps its own together.
      for (const unit of unbreakableUnits(graphemes)) {
        const word = this.#appendSpan(visual, '');
        if (!breaksWords && !BREAKS_INSIDE.test(unit.join(''))) {
          this.#renderer.setStyle(word, 'white-space', 'nowrap');
        }
        for (const char of unit) this.#spans.push(this.#appendSpan(word, char));
      }
    }
    this.#renderer.appendChild(el, visual);
  }

  #appendSpan(parent: HTMLElement, text: string): HTMLElement {
    const span = this.#renderer.createElement('span') as HTMLElement;
    this.#renderer.setStyle(span, 'display', 'inline-block');
    if (text) this.#renderer.setProperty(span, 'textContent', text);
    this.#renderer.appendChild(parent, span);
    return span;
  }

  /**
   * Keeps the text available to assistive technology once the visible text is `aria-hidden`.
   * `aria-label` is only honoured on elements whose role may be named (ARIA 1.2 prohibits naming
   * generic, paragraph and similar roles, and screen readers ignore it there), so other hosts get a
   * visually hidden copy of the text instead.
   *
   * A host its author already named gets the copy too, whatever its role: the name stays as written
   * and the content stays behind it, which is what the element exposed before the split.
   */
  #labelHost(el: HTMLElement, text: string): void {
    const authorNamed = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
    if (!authorNamed && canBeNamed(el)) {
      this.#renderer.setAttribute(el, 'aria-label', text);
      this.#ownsLabel = true;
      return;
    }
    const copy = this.#renderer.createElement('span');
    this.#renderer.setAttribute(copy, 'data-move-text-label', '');
    for (const [prop, value] of VISUALLY_HIDDEN) this.#renderer.setStyle(copy, prop, value);
    this.#renderer.setProperty(copy, 'textContent', text);
    this.#renderer.appendChild(el, copy);
  }

  #reset(): void {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#players.forEach((p) => p.cancel());
    this.#players = [];

    // Restore the original content so a re-split starts from clean source text.
    const el = this.#host.nativeElement;
    if (this.#original) {
      while (el.firstChild) {
        this.#renderer.removeChild(el, el.firstChild);
      }
      this.#original.forEach((node) => this.#renderer.appendChild(el, node));
      this.#original = null;
      if (this.#ownsLabel) this.#renderer.removeAttribute(el, 'aria-label');
    }
    this.#ownsLabel = false;

    this.#spans = [];
    this.#frames = null;
  }

  ngOnDestroy(): void {
    this.#destroyed = true;
    // The host can outlive the directive (`animate.leave`), so it gets its own text back.
    this.#reset();
  }
}

/** White space a line can break at; no-break spaces stay inside their word. */
const WHITE_SPACE = /([^\S\u00a0\u202f]+)/;
/** Scripts written without spaces: a line may break before any of their characters. */
const CJK = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Characters after (or at) which browsers may break a line inside a word. */
const BREAKS_INSIDE = /[-/?\u00ad\u200b\u2010-\u2014]/;

/** Groups the graphemes of a space-delimited word into the pieces a line must not break. */
function unbreakableUnits(graphemes: readonly string[]): string[][] {
  const units: string[][] = [];
  for (const char of graphemes) {
    if (units.length === 0 || CJK.test(char)) units.push([]);
    units[units.length - 1].push(char);
  }
  return units;
}

/** Whether the host's own CSS lets the browser break a word that does not fit on a line. */
function canBreakWords(documentRef: Document, el: HTMLElement): boolean {
  const css = documentRef.defaultView?.getComputedStyle(el);
  return (
    ['anywhere', 'break-word'].includes(css?.overflowWrap ?? '') ||
    ['break-all', 'break-word'].includes(css?.wordBreak ?? '') ||
    css?.hyphens === 'auto'
  );
}

const VISUALLY_HIDDEN: readonly (readonly [string, string])[] = [
  ['position', 'absolute'],
  ['width', '1px'],
  ['height', '1px'],
  ['padding', '0'],
  ['margin', '-1px'],
  ['overflow', 'hidden'],
  ['clip', 'rect(0, 0, 0, 0)'],
  ['white-space', 'nowrap'],
  ['border', '0'],
];

const NAMEABLE_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BUTTON', 'SUMMARY']);
/**
 * Roles that must not be given a name made of their text: ARIA 1.2 prohibits naming most of them, and
 * naming the grouping ones says something the author did not (a named `region` becomes a landmark).
 */
const UNNAMED_ROLES = new Set([
  'article',
  'caption',
  'code',
  'deletion',
  'emphasis',
  'form',
  'generic',
  'group',
  'insertion',
  'none',
  'note',
  'paragraph',
  'presentation',
  'region',
  'strong',
  'subscript',
  'superscript',
  'mark',
  'suggestion',
  'time',
]);

function canBeNamed(el: HTMLElement): boolean {
  const role = el.getAttribute('role')?.trim().toLowerCase().split(/\s+/)[0];
  if (role) return !UNNAMED_ROLES.has(role);
  if (NAMEABLE_TAGS.has(el.tagName)) return true;
  return el.tagName === 'A' && el.hasAttribute('href');
}
