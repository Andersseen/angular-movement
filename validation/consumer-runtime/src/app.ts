import { afterNextRender, ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  MoveAnimationDirective,
  MoveDragDirective,
  MoveEnterDirective,
  MoveHoverDirective,
  MoveLeaveDirective,
  MoveLoopDirective,
  MovePresenceDirective,
  MovePresenceForDirective,
  MoveTextDirective,
} from 'angular-movement';
import { Composed, Dashboard, SharedDetail } from './layout';
import { NgComponentOutlet } from '@angular/common';
import { RouterLink, RouterOutlet } from '@angular/router';
// Replaced with an empty list when the package under test predates the motion scope.
import { ORCHESTRATION } from './orchestration-app';

/** A child that owns an endless loop and a hover handler — used to prove teardown cleans up. */
@Component({
  selector: 'app-spinner',
  imports: [MoveLoopDirective, MoveHoverDirective],
  template: `
    <div data-testid="spinner" [moveLoop]="'pulse'" [moveWhileHover]="{ scale: [1, 1.1] }">
      loop
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Spinner {}

interface Row {
  id: number;
  label: string;
}

/**
 * Packed-package runtime fixture. Uses *narrow* imports only (no aggregate), so the production
 * bundle also proves tree-shaking works from the published tarball.
 *
 * Everything the validation script asserts is reachable through a `data-testid`.
 */
@Component({
  selector: 'app-root',
  imports: [
    MoveAnimationDirective,
    MoveDragDirective,
    MoveEnterDirective,
    MoveHoverDirective,
    MoveLeaveDirective,
    MovePresenceDirective,
    MovePresenceForDirective,
    MoveLoopDirective,
    MoveTextDirective,
    Spinner,
    Dashboard,
    SharedDetail,
    Composed,
    NgComponentOutlet,
    RouterLink,
    RouterOutlet,
  ],
  template: `
    <h1 data-testid="title">Packed runtime</h1>
    <p data-testid="hydrated">{{ hydrated() }}</p>

    <button data-testid="toggle" (click)="open.set(!open())">toggle panel</button>
    <ng-container *movePresence="open()">
      <p data-testid="panel" moveEnter="fade-up" moveLeave="fade-down" moveDuration="200ms">
        panel
      </p>
    </ng-container>

    <div data-testid="card" [moveWhileHover]="{ scale: [1, 1.2] }" moveDuration="150ms">card</div>

    <div
      data-testid="drag"
      moveDrag
      [moveWhileDrag]="{ scale: [1, 1.05] }"
      [moveWhileHover]="{ opacity: [1, 0.9] }"
      style="width: 80px; height: 80px; margin: 24px; background: #888"
    >
      drag
    </div>

    <button data-testid="flip" (click)="on.set(!on())">flip state</button>
    <div
      data-testid="state"
      [moveAnimation]="{
        initial: { opacity: 0.4 },
        animate: { opacity: on() ? 1 : 0.4 },
        duration: 150,
      }"
    >
      state
    </div>

    <button data-testid="add" (click)="add()">add row</button>
    <ul>
      <li
        *movePresenceFor="let row of rows(); trackBy: byId"
        moveEnter="fade-up"
        moveLeave="fade-down"
        moveDuration="150ms"
        [attr.data-testid]="'row-' + row.id"
      >
        {{ row.label }}
        <button [attr.data-testid]="'remove-' + row.id" (click)="remove(row.id)">x</button>
      </li>
    </ul>

    <button data-testid="mount" (click)="mounted.set(!mounted())">mount spinner</button>
    @if (mounted()) {
      <app-spinner />
    }
    <button data-testid="marquee-toggle" (click)="marquee.set(!marquee())">marquee</button>
    @if (marquee()) {
      <div style="width: 400px; overflow: hidden">
        <div
          data-testid="marquee"
          [moveLoop]="{ x: ['0%', '-50%'] }"
          moveDuration="1000ms"
          moveEasing="linear"
          style="width: 400px; height: 20px; background: #777"
        ></div>
      </div>
    }

    <!-- Server-rendered as plain text; the toggle remounts it to prove repeated cleanup. -->
    <button data-testid="unicode-toggle" (click)="unicode.set(!unicode())">unicode</button>
    @if (unicode()) {
      <h2 data-testid="unicode" moveText="fade-up">A 👨‍👩‍👧‍👦 é 東京</h2>
    }

    <!-- Bare attribute (strictTemplates) on a generic host: text must stay exposed (spec 026). -->
    <p data-testid="text-generic" moveText>Generic host text</p>

    <div
      data-testid="bare-drag"
      moveDrag
      style="width: 60px; height: 60px; margin: 24px; background: #669; touch-action: none"
    >
      bare
    </div>

    <app-dashboard />
    <app-shared-detail />
    <app-composed />
    @for (component of orchestration; track component) {
      <ng-container *ngComponentOutlet="component" />
    }

    <nav>
      <a data-testid="nav-home" routerLink="/">Home</a>
      <a data-testid="nav-catalog" routerLink="/catalog">Catalog</a>
    </nav>
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly orchestration = ORCHESTRATION;
  protected readonly hydrated = signal('server');
  protected readonly open = signal(false);
  protected readonly on = signal(false);
  protected readonly mounted = signal(false);
  protected readonly marquee = signal(false);
  protected readonly unicode = signal(true);
  protected readonly rows = signal<Row[]>([{ id: 1, label: 'first' }]);
  protected readonly byId = (_: number, row: Row) => row.id;
  #next = 2;

  constructor() {
    afterNextRender(() => this.hydrated.set('client'));
  }

  protected add(): void {
    const id = this.#next++;
    this.rows.update((rows) => [...rows, { id, label: `row ${id}` }]);
  }

  protected remove(id: number): void {
    this.rows.update((rows) => rows.filter((r) => r.id !== id));
  }
}
