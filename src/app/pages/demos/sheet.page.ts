import type { RouteMeta } from '@analogjs/router';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MoveAnimator, MoveDragDirective, type MoveDragEvent } from 'movement';
import { DemoWorkbench } from '../../shared/components/demo-workbench/demo-workbench';

/** How far the sheet travels between open and closed, in px. */
const CLOSED_Y = 200;
const SPRING = { dampingRatio: 1, response: 0.4 };

const SOURCE = `<div #sheet moveDrag="y" [moveDragConstraints]="{ top: 0, bottom: 200 }"
     [moveDragSnapPoints]="[{ x: 0, y: 0 }, { x: 0, y: 200 }]"
     [moveDragMomentum]="true" [moveSpring]="{ dampingRatio: 1, response: 0.4 }">

// Buttons and Escape: same spring, keeping the velocity the sheet already has
animator.animate(sheet, { y: 200 }, { spring: { dampingRatio: 1, response: 0.4 } });`;

export const routeMeta: RouteMeta = { title: 'Bottom sheet demo — Angular Movement' };

@Component({
  selector: 'app-demo-sheet',
  imports: [DemoWorkbench, MoveDragDirective],
  host: { '(document:keydown.escape)': 'moveTo(false)' },
  template: `
    <app-demo-workbench
      title="Fluid bottom sheet"
      description="Drag or flick the sheet, catch it mid-flight and send it the other way. The buttons and Escape do the same, keeping the velocity it already has."
      [experimental]="true"
    >
      <div stage class="flex h-full w-full items-center justify-center p-4">
        <div
          class="border-accent/30 bg-accent/5 relative h-80 w-full max-w-sm overflow-hidden rounded-2xl border"
          data-testid="sheet-stage"
        >
          <div
            #sheet
            moveDrag="y"
            [moveDragConstraints]="constraints"
            [moveDragSnapPoints]="snapPoints"
            [moveDragMomentum]="true"
            [moveSpring]="spring"
            (moveDragEnd)="onRelease($event)"
            class="bg-surface border-accent/40 absolute inset-x-0 bottom-0 h-60 cursor-grab rounded-t-2xl border p-4 active:cursor-grabbing"
            data-testid="sheet"
          >
            <div class="bg-accent/50 mx-auto h-1.5 w-12 rounded-full" aria-hidden="true"></div>
            <h2 class="font-display text-text mt-4 font-semibold">Sheet</h2>
            <p class="text-text-muted text-sm">Flick down to dismiss, up to bring it back.</p>
          </div>
        </div>
      </div>

      <div controls class="flex items-center gap-2">
        <button
          type="button"
          class="border-accent/40 bg-surface text-text rounded-lg border px-4 py-2"
          (click)="moveTo(true)"
          data-testid="sheet-open"
        >
          Open
        </button>
        <button
          type="button"
          class="border-accent/40 bg-surface text-text rounded-lg border px-4 py-2"
          (click)="moveTo(false)"
          data-testid="sheet-close"
        >
          Close
        </button>
        <span class="text-text-muted text-sm" role="status" data-testid="sheet-state">
          {{ open() ? 'Open' : 'Closed' }}
        </span>
      </div>

      <pre code class="overflow-x-auto p-4 text-xs" tabindex="0"><code>{{ source }}</code></pre>
    </app-demo-workbench>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DemoSheet {
  readonly #animator = inject(MoveAnimator);
  readonly sheet = viewChild.required<ElementRef<HTMLElement>>('sheet');

  protected readonly open = signal(true);
  protected readonly spring = SPRING;
  protected readonly source = SOURCE;
  protected readonly constraints = { top: 0, bottom: CLOSED_Y };
  protected readonly snapPoints = [
    { x: 0, y: 0 },
    { x: 0, y: CLOSED_Y },
  ];

  protected moveTo(open: boolean): void {
    this.open.set(open);
    this.#animator.animate(this.sheet(), { y: open ? 0 : CLOSED_Y }, { spring: SPRING });
  }

  /** Mirrors the snap the directive chose: the release position projected by its momentum. */
  protected onRelease(event: MoveDragEvent): void {
    this.open.set(event.y + event.velocityY * 0.18 < CLOSED_Y / 2);
  }
}
