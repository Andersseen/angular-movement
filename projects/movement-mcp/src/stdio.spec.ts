import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Speaks the real protocol to the built CLI, as an MCP client would. Needs `pnpm build` first. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'dist/cli.js');
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

describe('stdio protocol', () => {
  const client = new Client({ name: 'movement-mcp-test', version: '0.0.0' });
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return { isError: result.isError === true, text: first.text };
  };

  beforeAll(async () => {
    if (!existsSync(CLI)) throw new Error('dist/cli.js missing: run `pnpm build` before testing.');
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI] }));
  });
  afterAll(() => client.close());

  it('reports the package version', () => {
    expect(client.getServerVersion()?.version).toBe(version);
  });

  it('exposes exactly the five tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'get_directive',
      'get_example',
      'get_guidelines',
      'list_directives',
      'list_presets',
    ]);
  });

  it('answers get_guidelines, filtered and unfiltered', async () => {
    const all = JSON.parse((await call('get_guidelines')).text);
    const timing = JSON.parse((await call('get_guidelines', { topic: 'timing' })).text);
    expect(all.length).toBeGreaterThan(timing.length);
    expect(timing.length).toBeGreaterThan(0);
  });

  it('returns import metadata with an example', async () => {
    const example = JSON.parse((await call('get_example', { nameOrSelector: 'moveDrag' })).text);
    expect(example.importStatement).toBe("import { MoveDragDirective } from 'angular-movement';");
    expect(example.imports).toEqual(['MoveDragDirective']);
  });

  it('flags an unknown directive as an error without crashing the server', async () => {
    for (const tool of ['get_directive', 'get_example']) {
      const result = await call(tool, { nameOrSelector: 'moveNothing' });
      expect(result.isError).toBe(true);
      expect(result.text).toContain('moveNothing');
    }
    expect((await call('list_presets')).isError).toBe(false);
  });
});
