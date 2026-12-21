'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../formatter.js');
const boxed = (n, body, eol = '\n', title = 'タイトル') => '=========' + eol + `Track ${n} ${title}` + eol + '========================' + eol + body;
const input = (n, body = '本文\n', eol = '\n') => ({ name: `track ${n}.txt`, text: boxed(n, body, eol) });

test('見出しだけ統一し、本文の文字・空白・改行・末尾を保持する', () => {
  const body = '\n　「こんにちは…」  \n\tト書き\ntrack03の続き\n😀\n\n';
  const r = F.merge([input(1, body)]);
  assert.equal(r.text, `${F.BORDER}\nトラック01\n${F.BORDER}\n${body}`);
  assert.equal(r.verified, true);
  assert.equal(F.inspect(r.text).candidates.length, 1);
});
test('番号の数値順で結合し、末尾改行がなくても本文を保持する', () => {
  const r = F.merge([input(10, '末尾'), input(2, '先頭')], { allowGaps: true });
  assert.deepEqual(r.plans.map(p => p.number), [2, 10]);
  assert.ok(r.text.includes(`先頭\n\n${F.BORDER}\nトラック10`));
  assert.ok(r.text.endsWith('末尾'));
});
test('CRLF・CR・混在改行を変更しない', () => {
  const body = 'A\r\nB\nC\rD\r\n\r\n';
  for (const eol of ['\r\n', '\r', '\n']) {
    const r = F.merge([input(1, body, eol)]);
    assert.equal(r.text, `${F.BORDER}${eol}トラック01${eol}${F.BORDER}${eol}${body}`);
    assert.equal(new TextDecoder().decode(r.bytes), r.text);
  }
});
test('全角数字・英字と日本語トラック見出しを認識する', () => {
  for (const heading of ['Ｔｒａｃｋ０１ タイトル', 'トラック ０１：題名', 'TR01 題名']) {
    const text = `＝＝＝\n${heading}\n===\n本文`;
    assert.equal(F.merge([{ name:'a.txt', text }]).text, `${F.BORDER}\nトラック01\n${F.BORDER}\n本文`);
  }
});
test('見出し前の空白行と本文中の区切り線を保持する', () => {
  const text = '\n \n' + boxed(1, '===\n本文\n===');
  const r = F.merge([{ name:'a.txt', text }]);
  assert.ok(r.text.startsWith('\n \n' + F.BORDER));
  assert.ok(r.text.endsWith('===\n本文\n==='));
});
test('見出しだけのファイルでも末尾改行を追加しない', () => {
  const r = F.merge([{name:'a.txt', text:'===\nTrack1 題名\n==='}]);
  assert.equal(r.text, `${F.BORDER}\nトラック01\n${F.BORDER}`);
});
test('重複番号を拒否する', () => assert.throws(() => F.merge([input(1), input(1)]), /重複/));
test('欠番には明示確認が必要', () => {
  assert.throws(() => F.merge([input(1), input(3)]), /欠番/);
  assert.deepEqual(F.merge([input(1), input(3)], {allowGaps:true}).gaps, [2]);
});
test('ファイル名と見出しの番号違いを黙って修正しない', () => {
  const item = {name:'track 2.txt', text:boxed(1,'本文')};
  assert.throws(() => F.merge([item]), /ファイル名/);
  assert.equal(F.merge([{...item, confirmed:true}]).plans[0].number, 1);
});
test('囲みなし見出しは確認した範囲だけ変更する', () => {
  const item = {name:'track 1.txt', text:'Track1 題名\n本文\n', candidateIndex:0};
  assert.throws(() => F.merge([item]), /範囲/);
  assert.ok(F.merge([{...item,confirmed:true}]).text.endsWith('\n本文\n'));
});
test('見出しのないファイルは確認後に追加、元テキストを全保持する', () => {
  const item = { name:'track 1.txt', text:' 本文\n\n', candidateIndex:null };
  assert.throws(() => F.merge([item]), /確認/);
  assert.equal(F.merge([{...item,confirmed:true}]).text, `${F.BORDER}\nトラック01\n${F.BORDER}\n 本文\n\n`);
});
test('本文中のTrack行だけでは候補にならない', () => {
  const info = F.inspect('本文\ntrack03の続き\n本文', 'track1.txt');
  assert.equal(info.candidates.length, 0);
});
test('前置きや複数の囲み見出しがある場合は自動置換しない', () => {
  for (const text of ['前置き\n' + boxed(1,'本文'), boxed(1,'本文\n') + boxed(2,'本文')]) {
    assert.equal(F.inspect(text).automatic, null);
    assert.throws(() => F.merge([{name:'a.txt',text}]), /番号|確認/);
  }
});
test('UTF-8 BOMは文字コード情報として処理し、出力はBOMを1個だけ付ける', () => {
  const d = F.decodeBytes(new TextEncoder().encode('\ufeff' + boxed(1,'本文')));
  const r = F.merge([{name:'a.txt', ...d}]);
  assert.deepEqual([...r.bytes.slice(0,3)], [239,187,191]);
  assert.ok(!r.text.startsWith('\ufeff'));
});
test('UTF-16 BOM、Shift_JIS明示選択と不正バイトの拒否', () => {
  assert.equal(F.decodeBytes(new Uint8Array([255,254,0x41,0,0x42,0])).text, 'AB');
  assert.equal(F.decodeBytes(new Uint8Array([254,255,0,0x41,0,0x42])).text, 'AB');
  assert.equal(F.decodeBytes(new Uint8Array([0x82,0xa0]), 'shift_jis').text, 'あ');
  assert.throws(() => F.decodeBytes(new Uint8Array([0xff])), /文字コード/);
  assert.throws(() => F.decodeBytes(new Uint8Array([0x82]), 'shift_jis'), /文字コード/);
});
test('空・NUL・不正番号・不正な候補は拒否する', () => {
  assert.throws(() => F.merge([]), /選んで/);
  assert.throws(() => F.decodeBytes(new TextEncoder().encode(' \n')), /空/);
  assert.throws(() => F.decodeBytes(new Uint8Array([65,0])), /NUL/);
  for (const number of [0,-1,1.5,10000,NaN]) assert.throws(() => F.merge([{...input(1), number}]), /番号/);
  assert.throws(() => F.merge([{...input(1), candidateIndex:99}]), /無効/);
});
test('本文の変更・削除・追加を検証が検出する', () => {
  const p = F.planFile(input(1,'本文\n'));
  assert.equal(F.verifyPlan(p,p.output.replace('本文','別文')), false);
  assert.equal(F.verifyPlan(p,p.output.slice(0,-1)), false);
  assert.equal(F.verifyPlan(p,p.output + ' '), false);
});
test('一度整えた台本に再適用しても本文や見出しが変わらない', () => {
  const first = F.merge([input(1,'本文\n')]);
  assert.equal(F.merge([{name:'a.txt',text:first.text}]).text, first.text);
});

test('合成した7本を番号順に結合し、混在した改行・記号・本文を保存用バイト列で照合する', () => {
  const source = [], expected = [];
  const line = '＝'.repeat(24);
  for (let n = 1; n <= 7; n++) {
    const eol = ['\r', '\n', '\r\n'][n % 3];
    const body = '　◆SE：音' + n + '  \r\n\t「テスト……♪」\n' + (n === 4 ? 'track03の続き\r' : '');
    source.unshift({ name: 'track' + n + '.txt', text: ['＝=＝', 'Track' + n + ' 題名', '====', body].join(eol) });
    expected.push([line, 'トラック0' + n, line, body].join(eol) + (n === 7 ? '' : eol.repeat(2)));
  }
  const result = F.merge(source);
  assert.deepEqual(Buffer.from(result.bytes), Buffer.from('\uFEFF' + expected.join('')));
});
test('3桁以上の番号はそのまま残す', () => {
  assert.match(F.merge([input(123)]).text, /\nトラック123\n/);
});
