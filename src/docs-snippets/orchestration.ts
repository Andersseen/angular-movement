import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { injectMotionScope, MoveMotionContext, MoveRunResult } from 'angular-movement';

/** Application work: honours the run's signal, so a cancelled save leaves no timer behind. */
export type SaveReport = (report: string, signal: AbortSignal) => Promise<boolean>;

const saveAfterDelay: SaveReport = (report, signal) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(report !== 'Errors'), 400);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  });

// #region doqs:orchestration-dashboard
@Component({
  selector: 'app-details-workflow',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .panel {
      border: 1px solid #8886;
      border-radius: 12px;
      margin-top: 12px;
      padding: 12px;
    }
    .cards {
      display: flex;
      gap: 8px;
    }
    .card {
      background: #8882;
      border-radius: 8px;
      flex: 1;
      padding: 12px;
    }
    button {
      margin-right: 6px;
    }
  `,
  template: `
    @for (name of reports; track name) {
      <button type="button" [attr.data-testid]="'wf-open-' + name" (click)="open(name)">
        {{ name }}
      </button>
    }
    <p>
      phase <output data-testid="wf-phase">{{ phase() }}</output> · save
      <output data-testid="wf-save-state">{{ saveState() }}</output> · committed
      <output data-testid="wf-committed">{{ committed().join(',') }}</output>
    </p>

    <section
      #panel
      class="panel"
      data-testid="wf-panel"
      [style.visibility]="phase() === 'closed' ? 'hidden' : 'visible'"
    >
      <h3>{{ selected() }}</h3>
      <div class="cards">
        @for (card of cardNames; track card) {
          <div #card class="card" data-testid="wf-card">{{ card }}</div>
        }
      </div>
      <p>
        <button type="button" data-testid="wf-save" (click)="save()">Save</button>
        <button type="button" data-testid="wf-cancel" (click)="cancel()">Cancel</button>
        <button type="button" data-testid="wf-close" (click)="close()">Close</button>
        <span #badge data-testid="wf-badge" style="display: inline-block">
          {{ saveState() === 'saved' ? '✓ Saved' : saveState() === 'failed' ? '✕ Not saved' : '' }}
        </span>
      </p>
    </section>
  `,
})
export class DetailsWorkflow {
  readonly persist = input<SaveReport>(saveAfterDelay);

  protected readonly reports = ['Revenue', 'Latency', 'Errors'];
  protected readonly cardNames = ['Today', 'Week', 'Month'];

  // Business state stays in the component; the scope only owns the motion between its changes.
  protected readonly selected = signal('Revenue');
  protected readonly phase = signal<'closed' | 'opening' | 'open' | 'closing'>('closed');
  protected readonly saveState = signal<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  protected readonly committed = signal<readonly string[]>([]);

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly cards = viewChildren<ElementRef<HTMLElement>>('card');
  private readonly badge = viewChild.required<ElementRef<HTMLElement>>('badge');

  // Destroying the component cancels whatever this scope is running.
  private readonly motion = injectMotionScope();

  async open(report: string): Promise<void> {
    this.selected.set(report);
    this.saveState.set('idle');
    this.phase.set('opening');

    const result = await this.motion.run((m) =>
      Promise.all([
        m.animate(this.panel(), { opacity: [0, 1], y: [16, 0] }, { duration: 220 }),
        m.stagger(this.cards(), { opacity: [0, 1], y: [10, 0] }, { each: 60, delay: 120 }),
      ]),
    );
    if (result.status === 'completed') this.phase.set('open');
  }

  async save(): Promise<void> {
    const report = this.selected();
    this.saveState.set('saving');
    this.phase.set('open');

    await this.motion.run(async (m) => {
      // If the user closes, cancels or switches report now, nothing below ever runs.
      const saved = await m.wait(this.persist()(report, m.signal));
      this.saveState.set(saved ? 'saved' : 'failed');
      if (!saved) {
        await m.animate(this.badge(), { x: [0, -8, 8, 0] }, { duration: 240 });
        return;
      }
      this.committed.update((all) => [...all, report]);
      await m.animate(this.badge(), { opacity: [0, 1], scale: [0.6, 1] }, { duration: 200 });
      await m.delay(500);
      await this.closeStages(m);
    });
  }

  cancel(): void {
    this.motion.cancel();
    this.saveState.set('idle');
    this.phase.update((phase) => (phase === 'closed' ? 'closed' : 'open'));
  }

  close(): Promise<MoveRunResult> {
    return this.motion.run((m) => this.closeStages(m));
  }

  /** A nested stage: a plain async function that receives the run's context. */
  private async closeStages(m: MoveMotionContext): Promise<void> {
    this.phase.set('closing');
    await m.animate(this.panel(), { opacity: [1, 0], y: [0, 16] }, { duration: 160 });
    this.phase.set('closed');
  }
}
// #endregion doqs:orchestration-dashboard

// #region doqs:orchestration-palette
@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .stage {
      min-height: 190px;
      position: relative;
    }
    .scrim {
      background: #6366f126;
      border-radius: 12px;
      inset: 0;
      position: absolute;
    }
    .box {
      padding: 12px;
      position: relative;
    }
    .item {
      display: block;
      margin-bottom: 6px;
      width: 100%;
    }
  `,
  template: `
    <button type="button" data-testid="palette-toggle" (click)="toggle()">Toggle palette</button>
    <p>
      state <output data-testid="palette-state">{{ state() }}</output> · last run
      <output data-testid="palette-result">{{ lastResult() }}</output>
    </p>
    <div class="stage" [style.visibility]="state() === 'closed' ? 'hidden' : 'visible'">
      <div #scrim class="scrim"></div>
      <div #box class="box" data-testid="palette-box">
        @for (command of commands; track command) {
          <button #item type="button" class="item" (click)="choose(command)">{{ command }}</button>
        }
        <small #hint data-testid="palette-hint">Choose a command, or toggle to dismiss.</small>
      </div>
    </div>
  `,
})
export class CommandPalette {
  protected readonly commands = ['New file', 'Search', 'Settings'];
  protected readonly state = signal<'closed' | 'opening' | 'open' | 'closing'>('closed');
  protected readonly chosen = signal<string | null>(null);
  protected readonly lastResult = signal('none');

  private readonly scrim = viewChild.required<ElementRef<HTMLElement>>('scrim');
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly items = viewChildren<ElementRef<HTMLElement>>('item');
  private readonly hint = viewChild.required<ElementRef<HTMLElement>>('hint');
  private readonly motion = injectMotionScope();

  toggle(): void {
    if (this.state() === 'closed' || this.state() === 'closing') void this.show();
    else void this.dismiss();
  }

  choose(command: string): void {
    this.chosen.set(command);
    void this.dismiss();
  }

  private async show(): Promise<void> {
    this.chosen.set(null);
    this.state.set('opening');
    this.report(
      await this.motion.run(async (m) => {
        await Promise.all([
          m.animate(this.scrim(), { opacity: [0, 1] }, { duration: 160 }),
          m.animate(this.box(), { opacity: [0, 1], y: [-12, 0] }, { duration: 220 }),
          m.stagger(this.items(), { opacity: [0, 1], x: [-10, 0] }, { each: 50, delay: 80 }),
        ]);
        this.state.set('open');
        await m.delay(250);
        await m.animate(this.hint(), { opacity: [0, 1] }, { duration: 200 });
      }),
    );
  }

  private async dismiss(): Promise<void> {
    this.state.set('closing');
    this.report(
      await this.motion.run(async (m) => {
        // The exit depends on what happened while the palette was open.
        const chosen = this.chosen() !== null;
        await m.animate(
          this.box(),
          chosen ? { opacity: [1, 0], y: [0, -24] } : { opacity: [1, 0], y: [0, 12] },
          { duration: chosen ? 220 : 140 },
        );
        await m.animate(this.scrim(), { opacity: [1, 0] }, { duration: 100 });
        this.state.set('closed');
      }),
    );
  }

  private report(result: MoveRunResult<unknown>): void {
    this.lastResult.set(
      result.status === 'cancelled' ? `cancelled: ${result.reason}` : result.status,
    );
  }
}
// #endregion doqs:orchestration-palette
