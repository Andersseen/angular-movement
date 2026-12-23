import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { VoltNativeButton } from '@voltui/components';
import { TemplateFiles, type TemplateSection } from './template-files';

/** The bar under each section that shows the code of what is right above it. */
@Component({
  selector: 'app-template-code',
  imports: [TemplateFiles, VoltNativeButton],
  template: `
    <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <button
        voltButton
        variant="outline"
        size="sm"
        type="button"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        {{ open() ? 'Hide' : 'Show' }} the {{ name() }} code
      </button>
      @if (open()) {
        <div class="mt-4 min-w-0">
          @defer {
            <app-template-files [section]="section()" />
          } @error {
            <p class="text-text-muted text-sm" role="alert">
              The code could not be loaded. Reload the page to try again.
            </p>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateCode {
  readonly section = input.required<TemplateSection>();
  readonly name = input.required<string>();
  protected readonly open = signal(false);
}
