import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Routes } from '@angular/router';
import {
  MoveAnimateDirective,
  MoveAnimationDirective,
  MoveEnterDirective,
  MoveInViewDirective,
  MovePresenceDirective,
  MoveTextDirective,
  provideMovement,
} from 'angular-movement';

/** `hydratedEntrances: 'skip'` (spec 032): every entrance, on screen, further down and created later. */
@Component({
  selector: 'app-hydrated',
  imports: [
    MoveAnimateDirective,
    MoveAnimationDirective,
    MoveEnterDirective,
    MoveInViewDirective,
    MovePresenceDirective,
    MoveTextDirective,
  ],
  template: `
    <section data-testid="hyd">
      <h2 data-painted moveText>Already painted</h2>
      <p data-painted data-testid="hyd-enter" moveEnter="fade-up">Enter</p>
      <p data-painted move="fade-up">Move</p>
      <p data-painted data-testid="hyd-state" [moveAnimation]="state()">State</p>
      <p data-painted moveInView="fade-up" moveInViewMargin="-49% 0px">In view</p>
      <p *movePresence="!closed()" data-painted data-testid="hyd-exit" move="fade-up">Exit</p>
      <button data-testid="hyd-change" (click)="moved.set(true)">Change</button>
      <button data-testid="hyd-close" (click)="closed.set(true)">Close</button>
      <button data-testid="hyd-add" (click)="added.set(true)">Add</button>
      @if (added()) {
        <p data-testid="hyd-added" moveEnter="fade-up">Added</p>
      }
      @defer (on immediate; hydrate on interaction) {
        <button data-painted data-testid="hyd-defer" moveEnter="fade-up" (click)="opened.set(true)">
          Deferred
        </button>
        @if (opened()) {
          <p data-testid="hyd-opened" moveEnter="fade-up">Opened</p>
        }
      }
      <div style="height: 200vh"></div>
      <p data-testid="hyd-far" moveInView="fade-up">Far</p>
      <h3 data-testid="hyd-far-text" moveText>Far text</h3>
    </section>
  `,
  // Over the shell, which is long enough to push the route off the screen.
  styles: `
    section {
      position: absolute;
      inset: 0 0 auto;
      z-index: 10;
      background: white;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Hydrated {
  protected readonly moved = signal(false);
  protected readonly closed = signal(false);
  protected readonly added = signal(false);
  protected readonly opened = signal(false);
  protected readonly state = () => ({
    initial: { opacity: 0, x: 0 },
    animate: { opacity: 1, x: this.moved() ? 40 : 0 },
  });
}

const page = { component: Hydrated };
export const HYDRATED_ROUTES: Routes = [
  {
    path: 'hydrated',
    ...page,
    providers: [provideMovement({ duration: '200ms', hydratedEntrances: 'skip' })],
  },
  { path: 'hydrated-play', ...page },
];
