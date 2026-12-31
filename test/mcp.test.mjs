import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, link, symlink, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const script = fileURLToPath(new URL('../mcp/server.mjs', import.meta.url));

test('MCP requires an explicit absolute notebook directory', () => {
  for (const args of [[], ['--root', '.'], ['--root', path.parse(process.cwd()).root]]) {
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});

test('read-only stdio client can browse a dedicated folder and read Unicode pages', async t => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'bookboard-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'Test notes');
  const outside = path.join(temp, 'other');
  for (const dir of [outside, ...['A', 'assets', '.drafts', 'node_modules'].map(n => path.join(root, n))]) {
    await mkdir(dir, { recursive: true });
  }
  const body = '# 雪 🌲\nA sample for testing.';
  await writeFile(path.join(root, 'A', '冬.md'), body);
  await writeFile(path.join(root, 'B.MD'), 'Short');
  for (const rel of ['.private.md', 'assets/file.md', '.drafts/hidden.md', 'x.txt', 'node_modules/lib.md']) {
    await writeFile(path.join(root, rel), 'Hidden');
  }
  await writeFile(path.join(root, 'big.md'), 'x'.repeat(1024 * 1024 + 1));
  const other = path.join(outside, 'other.md');
  await writeFile(other, 'Hidden');
  await link(other, path.join(root, 'duplicate.md'));
  await symlink(outside, path.join(root, 'alias'), process.platform === 'win32' ? 'junction' : 'dir');

  const client = new Client({ name: 'bookboard-test', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [script, '--root', root] }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['list_notes', 'read_note', 'search_notes']);
  assert.ok(tools.every(t => t.annotations.readOnlyHint));
  const call = (name, args) => client.callTool({ name, arguments: args });
  const data = async (name, args) => {
    const result = await call(name, args);
    assert.ok(!result.isError, JSON.stringify(result.content));
    return result.structuredContent;
  };
  const all = await data('list_notes', {});
  assert.deepEqual(all.results.map(r => r.path), ['A/冬.md', 'B.MD']);
  const first = await data('list_notes', { limit: 1 });
  assert.equal(first.nextOffset, 1);
  assert.equal((await data('list_notes', { offset: first.nextOffset })).results[0].path, 'B.MD');
  const search = await data('search_notes', { query: 'SaMPLe' });
  assert.equal(search.results.length, 1);
  assert.equal(search.results[0].line, 2);
  assert.equal((await data('search_notes', { query: 'Hidden' })).results.length, 0);
  const note = { path: search.results[0].path };
  const slice = await data('read_note', { ...note, limit: 5 });
  assert.equal(slice.text, '# 雪 🌲');
  assert.equal(slice.text + (await data('read_note', { ...note, offset: slice.nextOffset })).text, body);
  for (const invalid of [other, '../other/other.md', 'alias/other.md', 'duplicate.md', '.private.md', 'x.txt', 'big.md']) {
    const error = await call('read_note', { path: invalid });
    assert.equal(error.isError, true);
    assert.ok(!error.content[0].text.includes(temp));
  }
  assert.equal(await readFile(other, 'utf8'), 'Hidden');
});
