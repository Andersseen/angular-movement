import type { RouteMeta } from '@analogjs/router';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CommandPalette, DetailsWorkflow } from '../../../docs-snippets/orchestration';
import workflowSource from '../../../docs-snippets/orchestration.ts?raw';
import { DemoWorkbench } from '../../shared/components/demo-workbench/demo-workbench';
import { DemoCodeTabs } from '../../shared/components/demo-workbench/demo-code-tabs';

export const routeMeta: RouteMeta = { title: 'Motion scope demo — Angular Movement' };

@Component({
  selector: 'app-demo-orchestration',
  imports: [DemoWorkbench, DemoCodeTabs, DetailsWorkflow, CommandPalette],
  template: `
    <app-demo-workbench
      title="Motion scope · experimental"
      description="Sequence, parallel and stagger with a component-owned lifetime. Interrupt anything at any point."
      [canReset]="true"
      (resetRequested)="generation.update(next)"
      [scrollStage]="true"
    >
      <div controls>
        <p class="text-text-muted mb-4 text-sm">
          Open a report and close or switch it while it is still moving. Save, then switch before
          the answer arrives: the stale save never lands. “Errors” fails on purpose.
        </p>
        <button
          type="button"
          class="bg-accent/10 text-accent hover:bg-accent/20 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
          data-testid="orchestration-mount"
          (click)="mounted.set(!mounted())"
        >
          {{ mounted() ? 'Destroy components mid-run' : 'Mount components' }}
        </button>
      </div>
      <div stage class="grid gap-8">
        @for (key of [generation()]; track key) {
          @if (mounted()) {
            <section>
              <h2>Dashboard workflow</h2>
              <app-details-workflow />
            </section>
            <section>
              <h2>Command palette</h2>
              <app-command-palette />
            </section>
          }
        }
      </div>
      <app-demo-code-tabs code [files]="files" />
    </app-demo-workbench>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DemoOrchestration {
  protected readonly mounted = signal(true);
  protected readonly generation = signal(0);
  protected readonly next = (value: number): number => value + 1;
  protected readonly files = [
    { title: 'orchestration.ts', code: workflowSource.replace(/^\s*\/\/ #(end)?region.*\n/gm, '') },
  ];
}
