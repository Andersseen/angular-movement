import { ChangeDetectionStrategy, Component, Directive, signal } from '@angular/core';
import {
  MoveDragDirective,
  MoveEnterDirective,
  MoveHoverDirective,
  MoveInViewDirective,
  MoveLayoutDirective,
  MoveParallaxDirective,
  MovePresenceDirective,
  MoveSmoothScrollDirective,
  MoveStaggerDirective,
  MoveTapDirective,
  MoveTargetDirective,
  MoveTextDirective,
  MoveTriggerDirective,
  type MoveKeyframes,
  type MovePreset,
} from 'angular-movement';

/** `moveText` applied by another directive, with its input re-exposed under the consumer's name. */
@Directive({
  selector: '[appHeadline]',
  hostDirectives: [
    {
      directive: MoveTextDirective,
      inputs: ['moveText: appHeadline', 'moveTextSplit', 'moveDisabled'],
    },
  ],
})
export class Headline {}

/** Applied with no input at all: the defaults have to be usable. */
@Directive({
  selector: '[appReveal]',
  hostDirectives: [
    MoveTextDirective,
    { directive: MoveEnterDirective, inputs: ['moveEnter: appReveal'] },
  ],
})
export class Reveal {}

/**
 * Attributes written without a value, under `strictTemplates` (audit AM04). A bare attribute binds
 * `''`, so each directive whose attribute means something on its own must accept it. The ones that
 * need a preset, frames or variants (`moveEnter`, `moveInView`, `moveLoop`…) reject it on purpose:
 * written bare they would do nothing.
 */
@Component({
  selector: 'app-strict-templates',
  imports: [
    Headline,
    Reveal,
    MoveDragDirective,
    MoveEnterDirective,
    MoveHoverDirective,
    MoveInViewDirective,
    MoveLayoutDirective,
    MoveParallaxDirective,
    MovePresenceDirective,
    MoveSmoothScrollDirective,
    MoveStaggerDirective,
    MoveTapDirective,
    MoveTargetDirective,
    MoveTextDirective,
    MoveTriggerDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- moveText: bare, preset, bound preset, keyframes, union -->
    <h2 moveText>bare</h2>
    <p moveText moveTextSplit="words" moveTextStagger="20ms" moveDisabled>bare with options</p>
    <h2 moveText="fade-up">preset</h2>
    <h2 [moveText]="'zoom-in'">bound literal</h2>
    <h2 [moveText]="preset">bound preset</h2>
    <h2 [moveText]="frames">keyframes</h2>
    <h2 [moveText]="{ opacity: [0, 1], y: ['1rem', 0] }">inline keyframes</h2>
    <h2 [moveText]="either()">preset or keyframes</h2>

    <!-- hostDirectives -->
    <h2 appHeadline>bare through a host directive</h2>
    <h2 appHeadline="fade-down" moveTextSplit="words">preset through a host directive</h2>
    <h2 [appHeadline]="frames">keyframes through a host directive</h2>
    <h2 appReveal="fade-up">no text input exposed</h2>

    <!-- Every other attribute that means something without a value -->
    <button moveWhileHover moveWhileTap>hover and tap</button>
    <div moveDrag moveDragMomentum moveDragSnapToOrigin>drag</div>
    <div moveLayout moveDisabled>layout</div>
    <ul moveStagger>
      <li moveInView="fade-up" moveInViewOnce>stagger</li>
    </ul>
    <div moveParallax="0.3">parallax</div>
    <div moveTrigger #trigger="moveTrigger">trigger</div>
    <div moveTarget movePreset="lift">target</div>
    <div moveSmoothScroll>smooth scroll</div>
    <ng-container *movePresence="shown()"><p moveEnter="fade-up">presence</p></ng-container>
  `,
})
export class StrictTemplates {
  protected readonly preset: MovePreset = 'fade-up';
  protected readonly frames: MoveKeyframes = { opacity: [0, 1] };
  protected readonly either = signal<MovePreset | MoveKeyframes>('fade-up');
  protected readonly shown = signal(true);
}
