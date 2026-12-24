/**
 * Turns the README code blocks into source files, so `validate-consumer.mjs` compiles the text people
 * copy instead of a hand-kept duplicate of it.
 *
 * - A `ts` block that starts with an `import` claims to be complete, so it is compiled untouched.
 * - Every `html` block becomes the template of a component whose members stand in for the reader's own
 *   (`isOpen`, `items()`, `onDragEnd`…), type-checked under `strictTemplates`.
 * - Other `ts` blocks are fragments of a class and are not compiled here.
 */

/** Members the README templates refer to. A block using anything else fails to compile. */
const HOST_MEMBERS = `
  isOpen = true;
  isActive = false;
  items = signal([{ id: 1, label: 'One' }]);
  byId = (_: number, item: { id: number }) => item.id;
  open = signal(true);
  busy = signal(false);
  animate = signal(false);
  submitted = signal(false);
  onDragStart(event: MoveDragEvent): void { void event; }
  onDragMove(event: MoveDragEvent): void { void event; }
  onDragEnd(event: MoveDragEvent): void { void event; }
`;

/** Every fenced block of one Markdown document: `{ lang, code, line }`, `line` being the fence. */
export function fencedBlocks(markdown) {
  const blocks = [];
  let open = null;
  markdown.split('\n').forEach((text, index) => {
    if (open) {
      if (text.trim() === '```') {
        blocks.push({ lang: open.lang, line: open.line, code: open.lines.join('\n') });
        open = null;
      } else open.lines.push(text);
    } else if (/^```\w/.test(text)) {
      open = { lang: text.slice(3).trim(), line: index + 1, lines: [] };
    }
  });
  return blocks;
}

const isComplete = (block) => block.lang === 'ts' && /^import\s/.test(block.code);

/** `{ [fileName]: source }` for one README, plus how many blocks of each kind it produced. */
export function readmeModules(markdown, prefix) {
  const blocks = fencedBlocks(markdown);
  const files = {};
  for (const block of blocks.filter(isComplete)) {
    // `export {}` keeps a block without exports a module under `isolatedModules`.
    files[`${prefix}-l${block.line}.ts`] = `${block.code}\nexport {};\n`;
  }
  const templates = blocks.filter((block) => block.lang === 'html');
  const escape = (code) => code.replace(/[\\`]|\$\{/g, (match) => `\\${match}`);
  const components = templates.map(
    ({ code, line }) => `
@Component({ selector: 'readme-${prefix}-l${line}', imports: [MOVEMENT_DIRECTIVES, Pressable], template: \`${escape(code)}\` })
export class Line${line} {${HOST_MEMBERS}}
`,
  );
  if (components.length) {
    files[`${prefix}-templates.ts`] = `import { Component, Directive, signal } from '@angular/core';
import {
  MOVEMENT_DIRECTIVES,
  MoveHoverDirective,
  MoveTapDirective,
  type MoveDragEvent,
} from 'angular-movement';

/** The composed directive the README defines next to the template that uses it. */
@Directive({
  selector: '[appPressable]',
  hostDirectives: [
    { directive: MoveHoverDirective, inputs: ['moveDisabled'] },
    { directive: MoveTapDirective, inputs: ['moveDisabled'] },
  ],
})
export class Pressable {}


${components.join('')}`;
  }
  return {
    files,
    complete: Object.keys(files).filter((name) => !name.endsWith('-templates.ts')).length,
    templates: templates.length,
  };
}

/** One module importing all the others, so the application build reaches every example. */
export function readmeIndex(fileNames) {
  return fileNames
    .map((name, i) => `import * as example${i} from './${name.replace(/\.ts$/, '')}';`)
    .concat(
      `export const README_EXAMPLES: unknown[] = [${fileNames.map((_, i) => `example${i}`)}];`,
    )
    .join('\n')
    .concat('\n');
}
