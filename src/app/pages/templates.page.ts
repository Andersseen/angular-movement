import type { RouteMeta } from '@analogjs/router';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TemplateHero } from './templates/sections/hero/hero';
import { TemplateFeatureGrid } from './templates/sections/feature-grid/feature-grid';
import { TemplateSteps } from './templates/sections/steps/steps';
import { provideMovement } from 'movement';
import { TemplateSetup } from './templates/setup/template-setup';
import { TemplateCode } from './templates/code/template-code';
import { TemplateCta } from './templates/sections/cta/cta';

export const routeMeta: RouteMeta = {
  // The sections enter with the library, and this page is server-rendered: without this the title would be
  // painted, disappear on hydration and enter again. The setup below tells the reader to do the same.
  providers: [provideMovement({ hydratedEntrances: 'skip' })],
  title: 'Angular landing page template with motion · Angular Movement',
  meta: [
    {
      name: 'description',
      content:
        'A complete Angular landing page built with Angular Movement, VoltUI components and Lumen icons: hero, feature grid, steps and call to action, animated.',
    },
  ],
};

@Component({
  selector: 'app-templates',
  imports: [
    TemplateHero,
    TemplateFeatureGrid,
    TemplateSteps,
    TemplateCta,
    TemplateCode,
    TemplateSetup,
  ],
  template: `
    <div class="bg-bg text-text overflow-hidden pt-20">
      <app-template-hero />
      <app-template-code section="hero" name="hero" />
      <app-template-feature-grid />
      <app-template-code section="feature-grid" name="feature grid" />
      <app-template-steps />
      <app-template-code section="steps" name="steps" />
      <app-template-cta />
      <app-template-code section="cta" name="call to action" />
      <app-template-setup />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class TemplatesPage {}
