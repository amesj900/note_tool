const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, clipboard, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { execFile } = require('child_process');
const crypto = require('crypto');

// Keep this edition separate from existing BookBoard settings and notes.
const userData = process.env.BOOKBOARD_USERDATA || path.join(app.getPath('appData'), 'BookBoard-Clean');
fs.mkdirSync(userData, { recursive: true });
app.setPath('userData', userData);
if (!app.requestSingleInstanceLock()) app.quit();

protocol.registerSchemesAsPrivileged([{ scheme: 'note', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const chinese = process.argv.includes('--zh-hant');
const label = (en, zh) => chinese ? zh : en;
const BOARD = '.board.json';
const COLORS = ['ink', 'teal', 'moss', 'mustard', 'brick', 'plum'];
const IMG = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
let win, cfg = {}, ROOT;

/* ---------- 設定 ---------- */
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
function loadCfg() {
  try { cfg = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { cfg = {}; }
  ROOT = process.env.BOOKBOARD_ROOT || cfg.root || path.join(app.getPath('documents'), 'BookBoard-Clean');
}
const saveCfg = () => { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); writeAtomic(cfgFile(), JSON.stringify(cfg, null, 2)); };

/* ---------- 檔案 ---------- */
function writeAtomic(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  try { fs.renameSync(tmp, file); }
  catch { fs.writeFileSync(file, data); try { fs.unlinkSync(tmp); } catch {} } // 防毒軟體偶爾會鎖住檔案
}
function abs(rel = '') {
  const p = path.resolve(ROOT, String(rel));
  if (p !== path.resolve(ROOT) && !p.startsWith(path.resolve(ROOT) + path.sep)) throw new Error(label('Path is outside the notes folder', '路徑超出筆記資料夾'));
  return p;
}
const relOf = p => path.relative(ROOT, p).split(path.sep).join('/');
const parentOf = rel => rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
const baseOf = rel => rel.slice(rel.lastIndexOf('/') + 1);
const join = (d, n) => d ? d + '/' + n : n;
const uid = () => crypto.randomUUID().slice(0, 8);

const FULL = { '\\': '＼', '/': '／', ':': '：', '*': '＊', '?': '？', '"': '＂', '<': '＜', '>': '＞', '|': '｜' };
function safeName(s, fallback) {
  s = String(s || '').replace(/[\\/:*?"<>|]/g, c => FULL[c]).replace(/[\x00-\x1f]/g, ' ').trim().replace(/^\.+/, '').replace(/[. ]+$/, '').slice(0, 120);
  if (!s) s = fallback;
  if (/^(con|prn|aux|nul|com\d|lpt\d|assets)(\.|$)/i.test(s)) s = '_' + s;
  return s;
}
function freeName(dirAbs, base, ext = '', except) {
  let n = base + ext, i = 2;
  while (fs.existsSync(path.join(dirAbs, n)) && n.toLowerCase() !== except?.toLowerCase()) n = `${base} ${i++}${ext}`;
  return n;
}
function listDir(dirAbs) {
  const topics = [], notes = [];
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) { if (e.name !== 'assets') topics.push(e.name); }
    else if (/\.md$/i.test(e.name)) notes.push(e.name);
  }
  const cmp = (a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true });
  return { topics: topics.sort(cmp), notes: notes.sort(cmp) };
}

/* ---------- 白板：讀取時和資料夾裡的檔案對齊 ---------- */
function readBoard(rel) {
  const f = path.join(abs(rel), BOARD);
  let b = null;
  if (fs.existsSync(f)) {
    try { b = JSON.parse(fs.readFileSync(f, 'utf8')); }
    catch { fs.copyFileSync(f, f + '.壞掉的備份'); }
  }
  b = { items: [], links: [], view: null, ...b };
  const { topics, notes } = listDir(abs(rel));
  const T = new Set(topics), N = new Set(notes), seen = new Set();
  b.items = b.items.filter(i => {
    if (i.type === 'text') return true;
    const ok = (i.type === 'note' ? N : T).has(i.name) && !seen.has(i.type + i.name);
    seen.add(i.type + i.name);
    return ok;
  });
  for (const n of topics) if (!seen.has('topic' + n)) b.items.push(newItem(b, 'topic', n));
  for (const n of notes) if (!seen.has('note' + n)) b.items.push(newItem(b, 'note', n));
  const ids = new Set(b.items.map(i => i.id));
  b.links = b.links.filter(l => ids.has(l.a) && ids.has(l.b));
  return b;
}
const DIM = { note: [132, 176], topic: [236, 158], text: [300, 80] };
function newItem(b, type, name, at) {
  const [w, h] = DIM[type];
  let x = at ? at.x - w / 2 : 80, y = at ? at.y - h / 2 : 80;
  const hit = () => b.items.some(i => { const [iw, ih] = DIM[i.type], s = i.s || 1; return x < i.x + iw * s + 16 && x + w + 16 > i.x && y < i.y + ih * s + 16 && y + h + 16 > i.y; });
  const x0 = x, y0 = y;
  for (let k = 1; hit() && k < 400; k++) { x = x0 + (k % 6) * 170; y = y0 + Math.floor(k / 6) * 200; }
  const n = b.items.filter(i => i.type === type).length;
  return { id: uid(), type, name, x: Math.round(x), y: Math.round(y), s: 1, color: COLORS[n % COLORS.length] };
}
const writeBoard = (rel, b) => writeAtomic(path.join(abs(rel), BOARD), JSON.stringify({ items: b.items, links: b.links, view: b.view }, null, 1));
function withMeta(rel, b) {
  const meta = {};
  for (const i of b.items) {
    try {
      if (i.type === 'note') meta[i.id] = { size: fs.statSync(path.join(abs(rel), i.name)).size };
      if (i.type === 'topic') {
        const sub = readBoard(join(rel, i.name));
        meta[i.id] = { notes: sub.items.filter(k => k.type === 'note').map(k => k.color), topics: sub.items.filter(k => k.type === 'topic').length };
      }
    } catch {}
  }
  return { ...b, meta };
}
function tree(rel = '') {
  const { topics, notes } = listDir(abs(rel));
  const color = {};
  for (const i of readBoard(rel).items) color[i.type + i.name] = i.color;
  return {
    path: rel,
    topics: topics.map(n => ({ name: n, color: color['topic' + n], ...tree(join(rel, n)) })),
    notes: notes.map(n => ({ name: n.replace(/\.md$/i, ''), path: join(rel, n), color: color['note' + n] }))
  };
}

const h = (name, fn) => ipcMain.handle(name, (e, ...a) => fn(...a));
h('init', () => ({ root: ROOT, mcpScript: path.join(__dirname, 'mcp', 'server.mjs'), platform: process.platform, settings: cfg.ui || {} }));
h('settings', ui => { cfg.ui = { ...cfg.ui, ...ui }; saveCfg(); });
h('tree', () => tree());
h('board:load', rel => { const b = readBoard(rel); return withMeta(rel, b); });
h('board:save', (rel, b) => writeBoard(rel, b));
h('note:read', rel => fs.readFileSync(abs(rel), 'utf8').replace(/^\uFEFF/, ''));
h('note:write', (rel, t) => writeAtomic(abs(rel), t));
ipcMain.on('flush', (e, jobs) => {
  for (const j of jobs) try { j.board ? writeBoard(j.rel, j.board) : writeAtomic(abs(j.rel), j.text); } catch (err) { console.error(err); }
  e.returnValue = true;
});
h('create', (dir, type, title, at) => {
  const b = readBoard(dir), d = abs(dir);
  let name;
  if (type === 'note') { name = freeName(d, safeName(title, label('Untitled note', '未命名筆記')), '.md'); fs.writeFileSync(path.join(d, name), ''); }
  else { name = freeName(d, safeName(title, label('Untitled topic', '未命名主題'))); fs.mkdirSync(path.join(d, name)); }
  const it = newItem(b, type, name, at);
  b.items.push(it); writeBoard(dir, b);
  return { id: it.id, path: join(dir, name) };
});
h('rename', (rel, title) => {
  const dir = parentOf(rel), old = baseOf(rel), d = abs(dir), isNote = /\.md$/i.test(old) && fs.statSync(abs(rel)).isFile();
  const ext = isNote ? '.md' : '', cur = isNote ? old.replace(/\.md$/i, '') : old;
  const name = freeName(d, safeName(title, cur), ext, old);
  if (name === old) return rel;
  const b = readBoard(dir);
  fs.renameSync(abs(rel), path.join(d, name));
  for (const i of b.items) if (i.type === (isNote ? 'note' : 'topic') && i.name === old) i.name = name;
  writeBoard(dir, b);
  return join(dir, name);
});
h('move', (rel, dest) => {
  const dir = parentOf(rel), old = baseOf(rel);
  if (dir === dest) return rel;
  if (dest === rel || dest.startsWith(rel + '/')) throw new Error(label('Cannot move a topic into itself', '不能把主題移到它自己裡面'));
  const src = abs(rel), isNote = fs.statSync(src).isFile(), d = abs(dest);
  const from = readBoard(dir), to = readBoard(dest);
  const type = isNote ? 'note' : 'topic';
  const it = from.items.find(i => i.type === type && i.name === old);
  if (isNote) { // 圖片放在 assets/，跟著筆記一起帶過去
    const text = fs.readFileSync(src, 'utf8');
    let out = text;
    for (const m of new Set([...text.matchAll(/\]\((assets\/[^)\s]+)/g)].map(m => m[1]))) {
      let file; try { file = decodeURIComponent(m); } catch { continue; }
      const a = path.join(abs(dir), file);
      if (!path.resolve(a).startsWith(path.join(abs(dir), 'assets') + path.sep) || !fs.existsSync(a)) continue;
      fs.mkdirSync(path.join(d, 'assets'), { recursive: true });
      const p = path.parse(file), nn = freeName(path.join(d, 'assets'), p.name, p.ext);
      fs.copyFileSync(a, path.join(d, 'assets', nn));
      out = out.split('](' + m).join('](assets/' + encodeURIComponent(nn));
    }
    if (out !== text) writeAtomic(src, out);
  }
  const p = isNote ? path.parse(old) : { name: old, ext: '' };
  const name = freeName(d, p.name, p.ext);
  fs.renameSync(src, path.join(d, name));
  const ni = newItem(to, type, name); if (it) { ni.color = it.color; ni.s = it.s; }
  to.items.push(ni); writeBoard(dest, to);
  from.items = from.items.filter(i => i !== it);
  from.links = from.links.filter(l => l.a !== it?.id && l.b !== it?.id);
  writeBoard(dir, from);
  return join(dest, name);
});
h('trash', async rel => { if (!rel) throw new Error(label('Cannot delete the home board', '無法刪除主白板')); await shell.trashItem(abs(rel)); });
h('search', q => {
  q = q.toLowerCase(); const out = [];
  (function walk(rel) {
    const { topics, notes } = listDir(abs(rel));
    for (const n of notes) {
      if (out.length >= 60) return;
      const p = join(rel, n), title = n.replace(/\.md$/i, '');
      let t = ''; try { t = fs.readFileSync(abs(p), 'utf8'); } catch {}
      const k = t.toLowerCase().indexOf(q);
      if (title.toLowerCase().includes(q) || k >= 0)
        out.push({ path: p, name: title, dir: rel, snippet: k >= 0 ? t.slice(Math.max(0, k - 12), k + 48).replace(/\s+/g, ' ') : '' });
    }
    for (const t of topics) walk(join(rel, t));
  })('');
  return out;
});
h('asset', (dir, name, bytes) => {
  const p = path.parse(path.basename(name || 'image.png'));
  if (!IMG.test(p.ext)) throw new Error(label('Choose an image file', '只支援圖片檔'));
  const d = path.join(abs(dir), 'assets'); fs.mkdirSync(d, { recursive: true });
  const n = freeName(d, safeName(p.name, 'image'), p.ext.toLowerCase());
  fs.writeFileSync(path.join(d, n), Buffer.from(bytes));
  return 'assets/' + encodeURIComponent(n).replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16));
});
h('import', async dir => {
  const r = await dialog.showOpenDialog(win, { title: label('Import Markdown', '匯入 Markdown 檔'), properties: ['openFile', 'multiSelections'], filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }] });
  for (const f of r.filePaths) fs.copyFileSync(f, path.join(abs(dir), freeName(abs(dir), safeName(path.parse(f).name, label('Import', '匯入')), '.md')));
  if (r.filePaths.length) writeBoard(dir, readBoard(dir));
  return r.filePaths.length;
});
h('reveal', rel => rel ? shell.showItemInFolder(abs(rel)) : shell.openPath(ROOT));
h('chooseRoot', async () => {
  const r = await dialog.showOpenDialog(win, { title: label('Choose a notes folder', '選擇筆記存放的資料夾'), defaultPath: ROOT, properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled) return false;
  cfg.root = ROOT = r.filePaths[0]; saveCfg(); return true;
});
h('copy', t => clipboard.writeText(String(t)));
h('paste', () => clipboard.readText());
h('external', u => { if (/^(https?|mailto):/i.test(u)) shell.openExternal(u); });

/* ---------- 終端機 ---------- */
const terms = new Map(); let tid = 0;
const which = exe => (process.env.PATH || '').split(path.delimiter).some(d => { try { return d && fs.existsSync(path.join(d, exe)); } catch { return false; } });
h('term:shells', () => new Promise(res => {
  if (process.platform !== 'win32') return res([{ id: 'bash', label: 'Bash', kind: 'ps' }]);
  const list = [{ id: 'powershell', label: 'PowerShell', kind: 'ps' }];
  if (which('pwsh.exe')) list.push({ id: 'pwsh', label: 'PowerShell 7', kind: 'ps' });
  list.push({ id: 'cmd', label: label('Command Prompt', '命令提示字元'), kind: 'cmd' });
  execFile('wsl.exe', ['-l', '-q'], { encoding: 'buffer', timeout: 6000, windowsHide: true }, (err, out) => {
    if (!err && out) {
      const s = (out.includes(0) ? out.toString('utf16le') : out.toString('utf8')).replace(/\uFEFF/g, '');
      const ds = s.split(/\r?\n/).map(x => x.trim()).filter(x => x && !/^docker-desktop/.test(x));
      for (const d of ds) list.push({ id: 'wsl:' + d, label: ds.length > 1 ? 'WSL · ' + d : 'WSL', kind: 'wsl' });
    }
    res(list);
  });
}));
h('term:open', ({ shell: sh, dir, cols, rows }) => {
  const pty = require('node-pty');
  let cwd = ROOT; try { cwd = abs(dir); } catch {}
  let file, args = [];
  if (process.platform !== 'win32') file = process.env.SHELL || '/bin/bash';
  else if (sh.startsWith('wsl:')) { file = 'wsl.exe'; args = ['-d', sh.slice(4), '--cd', cwd]; }
  else if (sh === 'pwsh') { file = 'pwsh.exe'; args = ['-NoLogo']; }
  else if (sh === 'cmd') file = 'cmd.exe';
  else { file = 'powershell.exe'; args = ['-NoLogo']; }
  const p = pty.spawn(file, args, { name: 'xterm-256color', cols: cols || 80, rows: rows || 24, cwd, env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' } });
  const id = ++tid; terms.set(id, p);
  const send = (...a) => { if (win && !win.isDestroyed()) win.webContents.send(...a); };
  p.onData(d => send('term:data', id, d));
  p.onExit(({ exitCode }) => { terms.delete(id); send('term:exit', id, exitCode); });
  return id;
});
ipcMain.on('term:write', (e, id, d) => terms.get(id)?.write(d));
ipcMain.on('term:resize', (e, id, c, r) => { try { if (c > 1 && r > 0) terms.get(id)?.resize(c, r); } catch {} });
ipcMain.on('term:kill', (e, id) => { try { terms.get(id)?.kill(); } catch {} terms.delete(id); });

/* ---------- 第一次開啟 ---------- */
function ensureRoot() {
  fs.mkdirSync(ROOT, { recursive: true });
  fs.accessSync(ROOT, fs.constants.W_OK);
}

function createWindow() {
  const dark = cfg.ui?.theme === 'dark';
  win = new BrowserWindow({
    width: cfg.win?.width || 1360, height: cfg.win?.height || 860, minWidth: 760, minHeight: 520,
    backgroundColor: dark ? '#22302C' : '#F6F9FA', title: label('BookBoard', '書板筆記'), icon: path.join(__dirname, 'build', 'icon.png'), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  if (cfg.win?.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => { const [width, height] = win.getNormalBounds ? [win.getNormalBounds().width, win.getNormalBounds().height] : win.getSize(); cfg.win = { width, height, max: win.isMaximized() }; try { saveCfg(); } catch {} });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F12') win.webContents.toggleDevTools(); });
  win.loadFile('index.html', { query: { lang: chinese ? 'zh-Hant' : 'en' } });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadCfg();
  try { ensureRoot(); }
  catch (e) {
    dialog.showErrorBox(label('Unable to open the notes folder', '無法使用筆記資料夾'), `${ROOT}\n${e.message}\n\n${label('Using BookBoard-Clean in your home folder instead.', '這次會改用使用者資料夾下的「BookBoard-Clean」。')}`);
    ROOT = path.join(os.homedir(), 'BookBoard-Clean'); ensureRoot();
  }
  protocol.handle('note', req => {
    try {
      const p = abs(decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, ''));
      if (!IMG.test(p)) throw 0;
      return net.fetch(pathToFileURL(p).toString());
    } catch { return new Response('', { status: 404 }); }
  });
  createWindow();
});
app.on('window-all-closed', () => { for (const p of terms.values()) try { p.kill(); } catch {} app.quit(); });
