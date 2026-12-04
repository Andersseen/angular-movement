import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChild } from '@angular/core';
import { injectMotionScope, MoveAnimator, MoveRunResult } from 'angular-movement';
import { inject, Type } from '@angular/core';
// Copied next to this file by validate-consumer-runtime.mjs from src/docs-snippets.
import { CommandPalette, DetailsWorkflow } from './orchestration';

/** Property ownership and cancellation that only a real browser can show. */
@Component({
  selector: 'app-ownership',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button data-testid="own-coexist" (click)="coexist()">coexist</button>
    <button data-testid="own-conflict" (click)="conflict()">conflict</button>
    <button data-testid="own-set" (click)="takeOver()">set</button>
    <button data-testid="own-spring" (click)="spring()">spring</button>
    <output data-testid="own-result">{{ results().join(' ') }}</output>
    <output data-testid="own-later">{{ later() }}</output>
    <div #box data-testid="own-box" style="width: 40px; height: 40px; background: #567"></div>
  `,
})
export class Ownership {
  protected readonly results = signal<string[]>([]);
  protected readonly later = signal(0);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly animator = inject(MoveAnimator);
  private readonly first = injectMotionScope();
  private readonly second = injectMotionScope();

  private note(label: string, result: MoveRunResult<unknown>): void {
    const detail = result.status === 'cancelled' ? result.reason : result.status;
    this.results.update((all) => [...all, `${label}:${detail}`]);
  }

  protected async coexist(): Promise<void> {
    this.results.set([]);
    const a = this.first.run((m) => m.animate(this.box(), { x: [0, 30] }, { duration: 300 }));
    const b = this.second.run((m) =>
      m.animate(this.box(), { opacity: [1, 0.5] }, { duration: 120 }),
    );
    this.note('a', await a);
    this.note('b', await b);
  }

  protected async conflict(): Promise<void> {
    this.results.set([]);
    const a = this.first.run(async (m) => {
      await m.animate(this.box(), { x: [0, 200] }, { duration: 600 });
      this.later.update((n) => n + 1);
    });
    const b = this.second.run((m) => m.animate(this.box(), { x: [0, 12] }, { duration: 150 }));
    this.note('a', await a);
    this.note('b', await b);
  }

  protected async takeOver(): Promise<void> {
    this.results.set([]);
    const run = this.first.run(async (m) => {
      await Promise.all([
        m.animate(this.box(), { x: [0, 200] }, { duration: 600 }),
        m.animate(this.box(), { opacity: [0, 1] }, { duration: 600 }),
      ]);
      this.later.update((n) => n + 1);
    });
    this.animator.set(this.box(), { x: 5, opacity: 0.8 });
    this.note('run', await run);
  }

  protected async spring(): Promise<void> {
    this.results.set([]);
    const run = this.first.run(async (m) => {
      await m.animate(this.box(), { x: [0, 80] }, { spring: { stiffness: 60, damping: 4 } });
      this.later.update((n) => n + 1);
    });
    setTimeout(() => this.first.cancel(), 100);
    this.note('run', await run);
  }
}

/** Owns the workflows, so destroying them mid-run can be tested. */
@Component({
  selector: 'app-orchestration-host',
  imports: [DetailsWorkflow, CommandPalette, Ownership],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button data-testid="wf-mount" (click)="mounted.set(!mounted())">mount workflows</button>
    @if (mounted()) {
      <app-details-workflow />
      <app-command-palette />
      <app-ownership />
    }
  `,
})
export class OrchestrationHost {
  protected readonly mounted = signal(true);
}

export const ORCHESTRATION: Type<unknown>[] = [OrchestrationHost];
