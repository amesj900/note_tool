'use strict';

const { _electron: electron } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

const paragraph = 'Follow the river from the old bridge to the wetlands. Take the upper path after heavy rain.';
const body = [
  '# River walk', '## Field guide', paragraph, '## Next steps',
  '- [x] Trace the footpath\n- [ ] Mark drinking water stops\n- [ ] Add a short detour for rainy days',
  '## Equipment', 'Bring a notebook, a pencil and a compass.'
].join('\n\n');

async function check(chinese) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bookboard-ui-'));
  const root = path.join(tmp, 'notes');
  const env = { ...process.env, BOOKBOARD_USERDATA: path.join(tmp, 'profile'), BOOKBOARD_ROOT: root };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(root);
  const file = path.join(root, 'River walk.md');
  fs.writeFileSync(file, body);
  const desktop = await electron.launch({
    executablePath: require('electron'), args: chinese ? ['.', '--zh-hant'] : ['.'], env
  });
  try {
    // Stub the clipboard so this test never changes the user's clipboard.
    await desktop.evaluate(({ clipboard }) => { clipboard.writeText = text => { globalThis.copied = text; }; });
    const page = await desktop.firstWindow();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const field = id => page.locator('#ai-' + id);
    const launch = () => page.locator('#noteview .ai-launch').click();

    await page.locator('#boardview .ai-launch').click();
    await field('config-copy').click();
    const config = JSON.parse(await desktop.evaluate(() => globalThis.copied));
    assert.deepEqual(config.mcpServers.bookboard.args, [path.resolve('mcp/server.mjs'), '--root', root]);
    await page.keyboard.press('Escape');
    await page.locator('#tree .tn').filter({ hasText: 'River walk' }).click();
    await page.waitForFunction(() => window.bookboardEditor.capture()?.text.startsWith('# River'));
    await launch();
    assert.equal(await field('scope').innerText(), chinese ? '整篇筆記' : 'Entire note');
    assert.ok((await field('preview').inputValue()).endsWith(body));
    await field('close').click();

    const editor = page.locator('#cm .cm-content').first();
    await editor.click();
    await page.keyboard.press('Control+Home');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowRight');
    await launch();
    assert.equal(await field('scope').innerText(), chinese ? '只含選取文字' : 'Selection only');
    const prompt = await field('preview').inputValue();
    assert.ok(prompt.endsWith('Follow') && !prompt.includes('wetlands'));

    await field('file').setInputFiles({
      name: 'bad.json', mimeType: 'application/json',
      buffer: Buffer.from('{"version":1,"name":"demo","instruction":"test","script":"x"}')
    });
    await page.waitForFunction(() => document.querySelector('#ai-status').textContent.includes('JSON'));
    await field('file').setInputFiles('examples/action-items.json');
    await page.waitForFunction(() => document.querySelector('#ai-preview').value.includes('Markdown checkboxes'));
    await field('preview').fill('Edited prompt');
    await field('copy').click();
    assert.equal(await desktop.evaluate(() => globalThis.copied), 'Edited prompt');
    await page.locator('[data-pane="reply"]').click();
    await field('answer').fill('Trace');
    await field('replace').click();
    assert.equal(await page.evaluate(() => window.bookboardEditor.capture().text), body.replace('Follow', 'Trace'));
    await editor.click();
    await page.keyboard.press('Control+z');
    await page.waitForFunction(value => window.bookboardEditor.capture().text === value, body);

    await page.locator('[data-m="read"]').click();
    await page.locator('#preview h1').waitFor();
    await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#preview h1'));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    });
    await launch();
    assert.ok((await field('preview').inputValue()).endsWith('River walk'));
    await page.locator('[data-pane="reply"]').click();
    assert.equal(await field('replace').isVisible(), false);
    await field('answer').fill('## New section');
    await field('append').click();
    await page.waitForFunction(() => ['Saved', '已儲存'].includes(document.querySelector('#saved').textContent));
    assert.equal(fs.readFileSync(file, 'utf8'), body + '\n\n## New section');
    assert.deepEqual(errors, []);
    console.log('Passed desktop checks for ' + (chinese ? 'zh-Hant' : 'en'));
  } finally {
    await desktop.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

check(false).then(() => check(true)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
