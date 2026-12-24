import type { RouteMeta } from '@analogjs/router';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TemplateHero } from './templates/sections/hero/hero';
import { TemplateFeatureGrid } from './templates/sections/feature-grid/feature-grid';
import { TemplateSteps } from './templates/sections/steps/steps';
import { TemplateCode } from './templates/code/template-code';
import { TemplateCta } from './templates/sections/cta/cta';

export const routeMeta: RouteMeta = {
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
  imports: [TemplateHero, TemplateFeatureGrid, TemplateSteps, TemplateCta, TemplateCode],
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
      <p class="text-text-muted mx-auto max-w-7xl px-4 pb-16 text-sm sm:px-6 lg:px-8">
        The sections use Tailwind CSS with this site's colour names (<code>bg</code>,
        <code>surface</code>, <code>border</code>, <code>text</code>, <code>accent</code>). Define
        those in your theme, or replace the classes with your own.
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class TemplatesPage {}
