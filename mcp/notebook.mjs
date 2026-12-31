import { lstat, open, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';

const MAX_BYTES = 1024 * 1024;
const SKIP = new Set(['assets', 'node_modules']);
const compare = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
const inside = (root, file) => {
  const rel = path.relative(root, file);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
};

export async function openNotebook(folder) {
  if (!folder || !path.isAbsolute(folder)) throw Error('An absolute notes directory is required.');
  const root = await realpath(folder);
  if (root === path.parse(root).root || !(await lstat(root)).isDirectory()) {
    throw Error('Choose a dedicated notes directory.');
  }

  // Only use names enumerated by the host. Client input is never a file-system path.
  async function* walk(dir = root, prefix = '') {
    if (!inside(root, await realpath(dir))) return;
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort(compare)) {
      const name = entry.name;
      if (name.startsWith('.') || entry.isSymbolicLink() || /[\\:/\x00-\x1f]/.test(name)) continue;
      const file = path.join(dir, name);
      if (entry.isDirectory()) {
        if (!SKIP.has(name.toLowerCase())) yield* walk(file, prefix + name + '/');
      } else if (entry.isFile() && /\.md$/i.test(name)) {
        const stat = await lstat(file);
        if (stat.isFile() && stat.nlink === 1 && stat.size <= MAX_BYTES) {
          yield { file, stat, id: prefix + name };
        }
      }
    }
  }

  async function load({ file, stat }) {
    if (!inside(root, await realpath(file))) throw Error('Note unavailable.');
    const handle = await open(file, 'r');
    try {
      const current = await handle.stat();
      if (!current.isFile() || current.dev !== stat.dev || current.ino !== stat.ino ||
          current.nlink !== 1 || current.size > MAX_BYTES) throw Error('Note changed.');
      return (await handle.readFile('utf8')).replace(/^\uFEFF/, '');
    } finally {
      await handle.close();
    }
  }

  async function find({ query, offset = 0, limit = 20 }) {
    const results = [];
    const needle = query?.toLowerCase();
    let skipped = 0;
    for await (const note of walk()) {
      const row = { path: note.id, bytes: note.stat.size };
      if (needle) {
        const text = await load(note);
        const index = text.toLowerCase().indexOf(needle);
        if (index < 0 && !note.id.toLowerCase().includes(needle)) continue;
        row.line = index < 0 ? null : text.slice(0, index).split('\n').length;
        row.snippet = text.slice(Math.max(0, index - 64), Math.max(0, index) + 160);
      }
      if (skipped++ < offset) continue;
      if (results.length === limit) return { results, nextOffset: offset + limit };
      results.push(row);
    }
    return { results, nextOffset: null };
  }

  async function read({ path: id, offset = 0, limit = 12000 }) {
    for await (const note of walk()) {
      if (note.id !== id) continue;
      const chars = Array.from(await load(note));
      const end = offset + limit;
      return {
        path: id, text: chars.slice(offset, end).join(''),
        nextOffset: end < chars.length ? end : null
      };
    }
    throw Error('Note unavailable.');
  }
  return { find, read };
}
