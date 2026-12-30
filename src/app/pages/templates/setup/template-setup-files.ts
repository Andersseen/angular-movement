import { ChangeDetectionStrategy, Component } from '@angular/core';
import {
  DemoCodeTabs,
  type DemoCodeFile,
} from '../../../shared/components/demo-workbench/demo-code-tabs';
import appConfig from '../../../../docs-snippets/template/app.config.ts?raw';
import landing from '../../../../docs-snippets/template/landing/landing.ts?raw';
import routes from '../../../../docs-snippets/template/app.routes.ts?raw';
import styles from './styles.css?raw';

/** In the reader's project every section sits next to the landing. */
const besideLanding = (source: string) =>
  source.replace(/'(?:\.\.\/)+app\/pages\/templates\/sections\/[^/]+\//g, "'./");

const FILES: readonly DemoCodeFile[] = [
  { title: 'src/styles.css', code: styles },
  { title: '.postcssrc.json', code: '{\n  "plugins": {\n    "@tailwindcss/postcss": {}\n  }\n}\n' },
  { title: 'src/app/app.config.ts', code: appConfig },
  { title: 'src/app/app.routes.ts', code: routes },
  { title: 'src/app/landing/landing.ts', code: besideLanding(landing) },
];

/** Separate from the section so the text of the files loads only when it is near. */
@Component({
  selector: 'app-template-setup-files',
  imports: [DemoCodeTabs],
  template: `<app-demo-code-tabs [files]="files" />`,
  host: { class: 'block h-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TemplateSetupFiles {
  protected readonly files = FILES;
}
