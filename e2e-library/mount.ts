import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Page } from '@playwright/test';

const ROOT = resolve(__dirname, '..');
const LIBRARY = resolve(ROOT, 'dist/movement/fesm2022/angular-movement.mjs');
/** Guides whose examples the tests run; each becomes `window.snippets.<ClassName>`. */
const SNIPPETS = ['enter', 'patterns', 'presence', 'stagger-and-scroll', 'variants'];

interface Harness {
  /** The state bound as `s()` in a mounted template. */
  set(state: Record<string, unknown>): void;
  mount(template: string, state: Record<string, unknown>, config: object): Promise<void>;
  mountSnippet(name: string): Promise<void>;
  /** The instance of the mounted snippet. */
  instance: Record<string, unknown>;
}

declare global {
  interface Window {
    harness: Harness;
  }
}

let bundle: Promise<string> | undefined;

/** The built library, Angular with its JIT compiler, and the documentation examples. */
function bundled(): Promise<string> {
  return (bundle ??= (async () => {
    if (!existsSync(LIBRARY)) throw new Error('Run `pnpm exec ng build movement` first.');
    const fromRoot = createRequire(resolve(ROOT, 'package.json'));
    const { build } = createRequire(fromRoot.resolve('@angular/build'))('esbuild');
    const result = await build({
      stdin: {
        resolveDir: ROOT,
        loader: 'ts',
        contents: `
          import '@angular/compiler';
          import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
          import { bootstrapApplication } from '@angular/platform-browser';
          import { MOVEMENT_DIRECTIVES, provideMovement } from 'angular-movement';
          ${SNIPPETS.map((file, i) => `import * as s${i} from './src/docs-snippets/${file}';`).join('\n')}
          const snippets = { ${SNIPPETS.map((_, i) => `...s${i}`).join(', ')} };
          const start = async (component, selector, config) => {
            document.body.append(document.createElement(selector));
            const app = await bootstrapApplication(component, {
              providers: [provideZonelessChangeDetection(), provideMovement(config)],
            });
            harness.instance = app.components[0].instance;
          };
          const harness = {
            instance: null,
            set(state) { this.instance.s.update((old) => ({ ...old, ...state })); },
            mount(template, state, config) {
              const App = Component({
                selector: 'app-root', imports: [...MOVEMENT_DIRECTIVES], template,
              })(class { s = signal(state); });
              return start(App, 'app-root', config);
            },
            mountSnippet(name) {
              const component = snippets[name];
              return start(component, component.ɵcmp.selectors[0][0], {});
            },
          };
          window.harness = harness;
        `,
      },
      alias: { 'angular-movement': LIBRARY },
      // Declared, not defined, in the reduced-motion example.
      banner: { js: 'var settings = { animationsOff: false };' },
      tsconfigRaw: {
        compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false },
      },
      bundle: true,
      format: 'iife',
      write: false,
      logLevel: 'error',
    });
    return result.outputFiles[0].text as string;
  })());
}

async function openPage(page: Page, css: string): Promise<void> {
  await page.setContent(
    `<!doctype html><html lang="en"><head><style>body { margin: 0 } ${css}</style></head><body></body></html>`,
  );
  await page.addScriptTag({ content: await bundled() });
}

interface MountOptions {
  state?: Record<string, unknown>;
  config?: object;
  css?: string;
}

/** Mounts `template` with every directive available and `state` readable as `s()`. */
export async function mount(
  page: Page,
  template: string,
  { state = {}, config = {}, css = '' }: MountOptions = {},
): Promise<void> {
  await openPage(page, css);
  await page.evaluate(([t, s, c]) => window.harness.mount(t, s, c), [
    template,
    state,
    config,
  ] as const);
}

/** Mounts one component of `src/docs-snippets`, exactly as the documentation shows it. */
export async function mountSnippet(page: Page, name: string, css = ''): Promise<void> {
  await openPage(page, css);
  await page.evaluate((n) => window.harness.mountSnippet(n), name);
}
