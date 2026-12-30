'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const format = require('../formatter.js');

test('英字ごとにトラックと特典を通して採番し、同じ名称の素材も番号で区別する', () => {
  const input = [
    'TR02', '\t＊足音OS2-1', '＊足音YU2-2', 'TR03', '＊足音OS3-1', 'TR特典',
    '＊足音YU☆-1', '＊足音OS☆-2', '（乙｜ループ：＊足音YU☆-1　ここから)',
    '（甲｜ループ：足音OS2-1　ここまで）', '（甲｜ループ：足音OS☆-2　再開）'
  ];
  const plan = format(input.join('\r\n'));
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.text.split('\r\n'), [
    'TR02', '\t＊OS1　足音', '＊YU1　足音', 'TR03', '＊OS2　足音', 'TR特典',
    '＊YU2　足音', '＊OS3　足音', '（乙｜ループ：YU2足音　ここから)',
    '（甲｜ループ：OS1足音　ここまで）', '（甲｜ループ：OS3足音　再開）'
  ]);
  assert.equal(plan.referenceCount, 3);
  assert.equal(format(plan.text).changes.length, 0);
});

test('先に出てくる参照、番号のみ、複数回の参照、全角英数字、桁違いの番号', () => {
  const input = ['（甲｜ループ：ＡＢ２－１０　ここから）', '＊風AB2-1', '＊雨AB2-10',
    '(甲|ループ:雨AB2-10 中断)', '（甲｜ループ：AB2-10雨　再開）', '（甲｜ループ：AB2-10　ここまで）'];
  const plan = format(input.join('\n'));
  assert.deepEqual(plan.text.split('\n'), ['（甲｜ループ：AB2　ここから）', '＊AB1　風', '＊AB2　雨',
    '(甲|ループ:AB2雨 中断)', '（甲｜ループ：AB2雨　再開）', '（甲｜ループ：AB2　ここまで）']);
  assert.equal(plan.definitions[1].refs, 4);
});

test('欠落・重複・複数候補があるときは一部だけを変えない', () => {
  for (const bad of ['（甲｜ループ：OS3-2　ここまで）', '＊風OS2-1', '＊風OS2-2と雨OS2-3']) {
    const text = '＊足音OS2-1\n' + bad;
    const plan = format(text);
    assert.equal(plan.text, text);
    assert.match(plan.errors[0], /2行目/);
    assert.equal(plan.changes.length, 0);
  }
});

test('コメント・台詞・SE・編集指示・番号なしの行や空行は保持する', () => {
  const other = '%%%\n＊風OS2-1\n%%%\nOS2-1です\n◆SE：OS2-1\n■編集：OS2-1\n＊無番号\n\n';
  const plan = format(other + '＊声OS2-1　20秒\n');
  assert.equal(plan.text, other + '＊OS1　声　20秒\n');
  assert.deepEqual(plan.skipped, [7]);
  assert.equal(plan.changes.length, 1);
});

test('すでに先頭にある番号と新しい番号が入れ替わっても連鎖しない', () => {
  const plan = format('＊OS2　風\n＊OS1　雨\n（甲｜ループ：OS1　ここから）');
  assert.equal(plan.text, '＊OS1　風\n＊OS2　雨\n（甲｜ループ：OS2　ここから）');
});

test('連続する空白行を1行にまとめ、単独の空白行と台詞の空白を残す', () => {
  const plan = format('　台詞  \r\n\r\n　\r\n\t\r\n\u200b\r\n次\r\n\r\n最後');
  assert.equal(plan.text, '　台詞  \r\n\r\n次\r\n\r\n最後');
  assert.deepEqual(plan.blankRuns, [{ line: 2, count: 4 }]);
  assert.equal(plan.removedBlankLines, 3);
  assert.equal(plan.changes.length, 0);
  assert.equal(format(plan.text).removedBlankLines, 0);
});

test('先頭と末尾も1行残し、番号変更と参照は整形前の行番号で確認できる', () => {
  const plan = format('\n\n＊風OS2-1\n\n\n（甲｜ループ：風OS2-1　ここから）\n\n\n');
  assert.equal(plan.text, '\n＊OS1　風\n\n（甲｜ループ：OS1風　ここから）\n');
  assert.deepEqual(plan.changes.map(c => c.line), [3, 6]);
  assert.deepEqual(plan.blankRuns, [{ line: 1, count: 2 }, { line: 4, count: 2 }, { line: 7, count: 3 }]);
});

test('番号にエラーがあれば空白行も変更しない', () => {
  const text = '＊風OS2-1\n\n\n＊雨OS2-1';
  const plan = format(text);
  assert.equal(plan.text, text);
  assert.equal(plan.removedBlankLines, 0);
});
