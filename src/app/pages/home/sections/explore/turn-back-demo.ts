import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MoveVariantsDirective } from 'movement';
import { VoltNativeButton } from '@voltui/components';

/**
 * Slow on purpose: the visitor is meant to press again before it arrives, and see it turn back from
 * where it is. The runner spans the way that is left to travel, so `100%` of itself is the whole trip
 * at any width.
 */
@Component({
  selector: 'app-turn-back-demo',
  imports: [MoveVariantsDirective, VoltNativeButton],
  template: `
    <div class="flex min-h-40 flex-col justify-center gap-6">
      <div class="border-border relative h-16 rounded-2xl border border-dashed">
        <div
          class="absolute inset-y-0 left-0 w-[calc(100%-4rem)]"
          data-testid="turn-back-target"
          [moveVariants]="variants"
          [moveVariant]="open() ? 'there' : 'here'"
          moveDuration="2s"
          moveEasing="ease-in-out"
        >
          <span
            class="bg-accent block h-full w-16 rounded-2xl shadow-[0_0_30px_var(--color-accent-glow)]"
          ></span>
        </div>
      </div>
      <div class="flex flex-col items-center gap-2 text-center">
        <button voltButton type="button" (click)="open.set(!open())">
          {{ open() ? 'Send it back' : 'Send it over' }}
        </button>
        <p class="text-text-muted m-0 text-sm motion-reduce:hidden">
          Press again before it arrives.
        </p>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class TurnBackDemo {
  protected readonly open = signal(false);
  protected readonly variants = { here: { x: '0%' }, there: { x: '100%' } };
}
