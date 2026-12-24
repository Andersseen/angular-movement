import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  DemoCodeTabs,
  type DemoCodeFile,
} from '../../../shared/components/demo-workbench/demo-code-tabs';
import cta from '../sections/cta/cta.ts?raw';
import featureGrid from '../sections/feature-grid/feature-grid.ts?raw';
import hero from '../sections/hero/hero.ts?raw';
import livePreview from '../sections/hero/live-preview.ts?raw';
import steps from '../sections/steps/steps.ts?raw';

export type TemplateSection = 'hero' | 'feature-grid' | 'steps' | 'cta';

/** The file as it runs here, with the library under the name it has on npm. */
const file = (title: string, source: string): DemoCodeFile => ({
  title,
  code: source.replace("from 'movement'", "from 'angular-movement'"),
});

const FILES: Record<TemplateSection, readonly DemoCodeFile[]> = {
  hero: [file('hero.ts', hero), file('live-preview.ts', livePreview)],
  'feature-grid': [file('feature-grid.ts', featureGrid)],
  steps: [file('steps.ts', steps)],
  cta: [file('cta.ts', cta)],
};

/** The source of one section. Separate from its toggle so the text loads only when it is opened. */
@Component({
  selector: 'app-template-files',
  imports: [DemoCodeTabs],
  template: `<app-demo-code-tabs [files]="files()" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateFiles {
  readonly section = input.required<TemplateSection>();
  protected readonly files = computed(() => FILES[this.section()]);
}
