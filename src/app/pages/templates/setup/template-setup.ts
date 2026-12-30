import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CodeBlock } from '../../../shared/components/code-block/code-block';
import { TemplateSetupFiles } from './template-setup-files';

/** Everything a new Angular project needs before the copied sections look as they do here. */
const INSTALL =
  'npm install angular-movement @voltui/components @angular/cdk lumen-icons\n' +
  'npm install -D tailwindcss @tailwindcss/postcss postcss';

@Component({
  selector: 'app-template-setup',
  imports: [CodeBlock, TemplateSetupFiles],
  template: `
    <section
      id="setup"
      class="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6 lg:px-8"
      aria-labelledby="setup-title"
    >
      <h2 id="setup-title" class="text-3xl font-bold tracking-tight md:text-5xl">
        Use it in your project
      </h2>
      <ol class="text-text-muted mt-8 space-y-10 p-0">
        <li class="min-w-0">
          <h3 class="text-text text-lg font-semibold">1. Install the packages</h3>
          <p class="mt-1 mb-4">
            In an Angular 21.2 or 22 project. Keep <code>&#64;angular/cdk</code> on the same major
            as Angular.
          </p>
          <app-code-block title="Terminal" language="bash" [code]="install" />
        </li>
        <li class="min-w-0">
          <h3 class="text-text text-lg font-semibold">2. Copy the setup files</h3>
          <p class="mt-1 mb-4">
            <code>styles.css</code> loads Tailwind CSS, the Volt UI theme and this page's colours.
            <code>app.config.ts</code> turns the theme on. Set <code>dark: false</code> there for
            the light version. It also sets <code>hydratedEntrances: 'skip'</code>: with server
            rendering, the first screen is already visible when Angular starts, and this keeps it
            from hiding and playing its entrance again. In <code>src/app/app.html</code>, leave only
            <code>&lt;router-outlet /&gt;</code>.
          </p>
          <div class="h-[28rem]">
            @defer (on viewport) {
              <app-template-setup-files />
            } @placeholder {
              <div class="border-border h-full rounded-2xl border"></div>
            } @error {
              <p class="text-text-muted text-sm" role="alert">
                The files could not be loaded. Reload the page to try again.
              </p>
            }
          </div>
        </li>
        <li class="min-w-0">
          <h3 class="text-text text-lg font-semibold">3. Copy the sections</h3>
          <p class="mt-1 mb-0">
            Open the code under each section above and save its files in
            <code>src/app/landing</code>, with the names on their tabs.
          </p>
        </li>
      </ol>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateSetup {
  protected readonly install = INSTALL;
}
