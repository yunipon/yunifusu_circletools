'use strict';
// Optional integration test. Run with Node, PHP CLI and Playwright Chromium.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { Document, Packer, Paragraph, TextRun, Header, Tab } = require('docx');

async function wordTrack(n) {
  const doc = new Document({ sections: [{
    headers: { default: new Header({ children: [new Paragraph('ヘッダーは除外')] }) },
    children: [
      new Paragraph('＝＝＝'), new Paragraph('Track' + n + ' 題名'), new Paragraph('====='),
      new Paragraph(''),
      new Paragraph({ children: [
        new TextRun('　本文 '), new TextRun({ text: String(n), bold: true }),
        new TextRun({ children: [new Tab(), '台詞  '] }),
        new TextRun({ break: 1, text: 'track03の続き♡' })
      ] }),
      new Paragraph('')
    ]
  }] });
  return { name: 'Track' + n + '.DOCX', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: await Packer.toBuffer(doc) };
}

test('専用整形の認証・取込・保存・本文照合・通信と自動保存の確認', { timeout: 45000 }, async t => {
  // Only copy the application into a disposable login environment.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'track-merge-'));
  const web = path.join(root, 'web');
  const tool = path.join(web, 'private');
  const samples = path.join(root, 'samples');
  fs.mkdirSync(path.join(tool, 'track-merge'), { recursive: true });
  fs.mkdirSync(samples);
  const source = path.resolve(__dirname, '../..');
  for (const file of ['auth.php', 'index.php', 'private.css', 'track-merge.php',
    'track-merge/app.js', 'track-merge/formatter.js', 'track-merge/word.js', 'track-merge/style.css']) {
    fs.copyFileSync(path.join(source, file), path.join(tool, file));
  }
  const password = randomUUID();
  fs.writeFileSync(path.join(web, '.private-access.php'),
    "<?php return ['password_hash'=>password_hash(getenv('TEST_PASSWORD'), PASSWORD_DEFAULT)];");
  const server = spawn('php', ['-d', 'session.save_path=' + root, '-d', 'sys_temp_dir=' + root,
    '-S', '127.0.0.1:0', '-t', web], { env: { ...process.env, TEST_PASSWORD: password } });
  let browser;
  t.after(async () => {
    await browser?.close();
    if (server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  const [startup] = await once(server.stderr, 'data');
  const base = String(startup).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base, String(startup));
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => requests.push(req.url()));
  const url = base + '/private/track-merge.php';
  await page.goto(url);
  assert.equal(await page.locator('#files').count(), 0);
  assert.equal((await page.content()).includes('ScriptFormatter'), false);
  await page.fill('input[type=password]', password);
  await page.click('button');
  const response = page.waitForResponse(url);
  await page.locator('a[href="track-merge.php"]').click();
  const headers = (await response).headers();
  assert.match(headers['content-security-policy'], /connect-src 'none'/);
  assert.match(headers['content-security-policy'], /form-action 'none'/);
  assert.match(headers['cache-control'], /no-store/);
  await page.waitForURL(url);
  await page.waitForLoadState('load');
  assert.equal(await page.locator('script[src], form, iframe').count(), 0);
  await page.evaluate(() => {
    window.fileReads = [];
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () { window.fileReads.push(this.name); return read.call(this); };
    window.writes = [];
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { window.writes.push(key); return set.call(this, key, value); };
  });
  requests.length = 0;
  const border = '＝'.repeat(24);
  const body1 = '\r\n　台詞　 \r\n◆SE：音\t\ntrack03の続き\r\n';
  const body2 = '（補足）\n💡<img src="/never-request">\n末尾  ';
  const files = {
    'Track02.TXT': '＝＝＝\nＴＲ０２ 題名\n=====\n' + body2,
    'Track01.txt': '\uFEFF=====\r\nトラック１：題名\r\n＝=＝\r\n' + body1,
    'Track03.docx': 'Word dummy'
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(samples, name), text);
  const choose = async (id, files) => {
    const chooser = page.waitForEvent('filechooser');
    await page.click(id);
    await (await chooser).setFiles(files);
    await page.waitForFunction(() => !document.getElementById('choose-files').disabled);
  };
  await choose('#choose-folder', samples);
  await page.waitForSelector('.file-row');
  assert.deepEqual(await page.locator('.file-title').allTextContents(), ['Track01.txt', 'Track02.TXT']);
  assert.deepEqual((await page.evaluate(() => window.fileReads)).sort(), ['Track01.txt', 'Track02.TXT']);
  await page.click('#prepare');
  await page.click('#preview-section summary');
  assert.match(await page.inputValue('#preview'), /track03の続き/);
  const download = async (id, name) => {
    const event = page.waitForEvent('download');
    await page.click(id);
    const file = await event;
    assert.equal(file.suggestedFilename(), name);
    return fs.readFileSync(await file.path());
  };
  const expected = '\uFEFF' + border + '\r\nトラック01\r\n' + border + '\r\n' + body1
    + '\r\n\r\n' + border + '\nトラック02\n' + border + '\n' + body2;
  assert.deepEqual(await download('#download', '台本_統合.txt'), Buffer.from(expected));
  const report = JSON.parse(await download('#download-report', '台本_統合_検証.json'));
  assert.equal(report.bodyVerified, true);
  assert.deepEqual(report.files.map(f => f.track), [1, 2]);
  assert.ok(!JSON.stringify(report).includes('track03の続き'));
  for (const [name, text] of Object.entries(files)) assert.deepEqual(fs.readFileSync(path.join(samples, name)), Buffer.from(text));
  await page.setViewportSize({ width: 375, height: 760 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(await page.locator('h1').evaluate(el => el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))));
  await page.locator('input[type=number]').last().fill('3');
  assert.ok(await page.isHidden('#downloads'));
  await page.locator('.file-row').last().locator('input[type=checkbox]').check();
  await page.click('#prepare');
  assert.match(await page.textContent('#result-status'), /欠番/);
  await page.check('#allow-gaps');
  await page.click('#prepare');
  assert.ok(await page.isVisible('#downloads'));
  await page.click('#clear');
  assert.equal(await page.inputValue('#preview'), '');
  assert.ok(!await page.isChecked('#allow-gaps'));
  const txt = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
  const first = await wordTrack(1), second = await wordTrack(2);
  await choose('#choose-files', [second, first, txt('~$Track3.docx', 'lock')]);
  assert.deepEqual(await page.locator('.file-title').allTextContents(), [first.name, second.name]);
  assert.ok(await page.isVisible('#word-note'));
  await page.click('#prepare');
  assert.ok(await page.isVisible('#downloads'), await page.textContent('#result-status'));
  const expectedWord = [1, 2].map(n => [border, 'トラック0' + n, border, '',
    '　本文 ' + n + '\t台詞  ', 'track03の続き♡', ''].join('\n')).join('\n\n');
  assert.deepEqual(await download('#download', '台本_統合.txt'), Buffer.from('\uFEFF' + expectedWord));
  const wordReport = JSON.parse(await download('#download-report', '台本_統合_検証.json'));
  assert.deepEqual(wordReport.files.map(f => f.encoding), ['docx', 'docx']);
  assert.ok(wordReport.files.every(f => f.bodyVerified));
  await choose('#choose-files', [txt('only.txt', '===\nTR1\n===\nTXTだけ')]);
  assert.ok(await page.isHidden('#downloads'));
  assert.match(await page.textContent('#import-status'), /Word 2件を除外/);
  assert.deepEqual(await page.locator('.file-title').allTextContents(), ['only.txt']);
  const reads = await page.evaluate(() => window.fileReads);
  await choose('#choose-files', [second]);
  assert.deepEqual(await page.evaluate(() => window.fileReads), reads);
  await page.click('#prepare');
  assert.equal(await page.inputValue('#preview'), [border, 'トラック01', border, 'TXTだけ'].join('\n'));
  await page.click('#clear');
  await choose('#choose-files', [first, txt('broken.docx', 'broken')]);
  await page.click('#prepare');
  assert.match(await page.textContent('#result-status'), /broken.docx/);
  assert.ok(await page.isHidden('#downloads'));
  await page.click('#clear');
  await choose('#choose-files', [txt('a.txt', '===\nTR1\n===\n前\n===\nTR2\n===\n後')]);
  await page.click('#prepare');
  assert.match(await page.textContent('#result-status'), /候補が複数/);
  await page.locator('.file-fields select').last().selectOption('0');
  await page.locator('.file-row input[type=checkbox]').check();
  await page.click('#prepare');
  assert.ok((await page.inputValue('#preview')).endsWith('前\n===\nTR2\n===\n後'));
  await choose('#choose-files', [txt('b.txt', '===\nTrack01\n===\n本文')]);
  await page.click('#prepare');
  assert.match(await page.textContent('#result-status'), /重複/);
  assert.ok(await page.isHidden('#downloads'));
  await page.click('#clear');
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['冒頭から本文です。'], 'track 1.txt'));
    document.getElementById('dropzone').dispatchEvent(new DragEvent('drop', { dataTransfer }));
  });
  await page.waitForSelector('.file-row');
  await page.click('#prepare');
  assert.ok(await page.isHidden('#downloads'));
  await page.locator('.file-row input[type=checkbox]').check();
  await page.click('#prepare');
  assert.equal(await page.inputValue('#preview'), [border, 'トラック01', border, '冒頭から本文です。'].join('\n'));
  await page.click('#clear');
  await page.click('#demo');
  await page.click('#prepare');
  assert.ok(await page.isVisible('#downloads'));
  assert.deepEqual(await page.evaluate(async () => [
    window.writes, localStorage.length, sessionStorage.length, await indexedDB.databases(), await caches.keys()
  ]), [[], 0, 0, [], []]);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  await page.click('nav a');
  await page.click('button:has-text("ログアウト")');
  await page.goto(url);
  assert.equal(await page.locator('#files').count(), 0);
});
