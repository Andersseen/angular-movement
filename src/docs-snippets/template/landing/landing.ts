import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TemplateCta } from '../../../app/pages/templates/sections/cta/cta';
import { TemplateFeatureGrid } from '../../../app/pages/templates/sections/feature-grid/feature-grid';
import { TemplateHero } from '../../../app/pages/templates/sections/hero/hero';
import { TemplateSteps } from '../../../app/pages/templates/sections/steps/steps';

@Component({
  selector: 'app-landing',
  imports: [TemplateHero, TemplateFeatureGrid, TemplateSteps, TemplateCta],
  template: `
    <main class="bg-bg text-text overflow-hidden">
      <app-template-hero />
      <app-template-feature-grid />
      <app-template-steps />
      <app-template-cta />
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Landing {}
