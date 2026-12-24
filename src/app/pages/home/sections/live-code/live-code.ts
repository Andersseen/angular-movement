import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import type { MovePreset } from 'movement';
import { VoltNativeSelect, VoltSlider } from '@voltui/components';
import { EnterExample } from '../../../../motion-examples/enter/enter-example';

const PRESETS: readonly MovePreset[] = ['fade-up', 'slide-up', 'zoom-in', 'blur-in', 'bounce-in'];
const EASINGS = ['ease-out', 'ease-in-out', 'linear'] as const;

/**
 * Code-to-result: the controls drive the real `moveEnter` directive (through the same wrapper the
 * documentation playground uses) and `code` is built from the same signals, so what you copy is what
 * you see. `moveEnter` plays once per element, so each change recreates it.
 */
@Component({
  selector: 'app-live-code',
  imports: [EnterExample, VoltNativeSelect, VoltSlider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid items-center gap-6 sm:grid-cols-2">
      <div class="grid gap-4">
        <label class="grid gap-2">
          <span class="text-text-muted text-sm font-medium">Preset</span>
          <select
            voltNativeSelect
            [value]="preset()"
            (change)="preset.set($any($event.target).value)"
          >
            @for (p of presets; track p) {
              <option [value]="p">{{ p }}</option>
            }
          </select>
        </label>
        <label class="grid gap-2">
          <span class="text-text-muted text-sm font-medium">Easing</span>
          <select
            voltNativeSelect
            [value]="easing()"
            (change)="easing.set($any($event.target).value)"
          >
            @for (e of easings; track e) {
              <option [value]="e">{{ e }}</option>
            }
          </select>
        </label>
        <div class="grid gap-2">
          <span class="text-text-muted text-sm font-medium">Duration: {{ duration() }}ms</span>
          <volt-slider
            ariaLabel="Duration"
            [min]="100"
            [max]="1500"
            [step]="50"
            [value]="duration()"
            (valueChange)="duration.set($event)"
          />
        </div>
      </div>
      <app-enter-example [preset]="preset()" [duration]="duration()" [easing]="easing()" />
    </div>
  `,
})
export class LiveCode {
  protected readonly presets = PRESETS;
  protected readonly easings = EASINGS;
  protected readonly preset = signal<MovePreset>('fade-up');
  protected readonly duration = signal(500);
  protected readonly easing = signal<string>('ease-out');

  /** The template for the values on screen; the section shows it under the result. */
  readonly code = computed(
    () =>
      `<div\n  moveEnter="${this.preset()}"\n  moveDuration="${this.duration()}ms"\n  moveEasing="${this.easing()}"\n>\n  Billing summary\n</div>`,
  );
}
