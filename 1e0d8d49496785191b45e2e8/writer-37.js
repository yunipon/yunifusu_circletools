// 文字列だけを受け取る変換処理。公開ツールでも再利用できる形にする。
function formatWriter37Adlibs(source) {
  const lines = source.split(/\r?\n/);
  const output = [];
  const changes = [];
  for (let index = 0; index < lines.length; index++) {
    const original = lines[index];
    const lineNumber = index + 1;
    const match = original.match(/^([\s\u200B]*＊)[\s\u200B]*(.*)$/);
    if (!match) { output.push(original); continue; }
    let body = match[2].replace(/[０-９]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xFEE0));
    body = body.replace(/演技/g, '');
    // 末尾の数値＋回だけを移す。演技文中の「何回」などは変更しない。
    const count = body.match(/[\t 　]*([0-9]+)回[\t 　]*$/);
    if (count) body = body.slice(0, count.index);
    body = body.replace(/[\t 　]*([0-9]+(?:[.．][0-9]+)?)秒/g, '　$1秒');
    const formatted = match[1] + body;
    const result = count ? [formatted, `■編集：${count[1]}回ループ`, ''] : [formatted];
    output.push(...result);
    if (count) {
      while (index + 1 < lines.length && /^[\s\u200B]*$/.test(lines[index + 1])) index++;
    }
    if (result.join('\n') !== original) changes.push({ line: lineNumber, before: original, after: result.join('\n') });
  }
  return { text: output.join('\n'), changes };
}

if (typeof document !== 'undefined') {
  const input = document.getElementById('scriptInput');
  const section = document.getElementById('previewSection');
  const status = document.getElementById('status');
  const undo = document.getElementById('undoButton');
  let pending = null;
  let backup = null;
  document.getElementById('previewButton').addEventListener('click', () => {
    const plan = formatWriter37Adlibs(input.value);
    pending = { source: input.value, ...plan };
    section.hidden = !plan.changes.length;
    status.textContent = plan.changes.length ? `${plan.changes.length}行の変更があります。` : '変更する箇所はありません。';
    document.getElementById('changeList').value = plan.changes.map(change => `${change.line}行目\n変更前：${change.before}\n変更後：${change.after}`).join('\n\n');
  });
  document.getElementById('applyButton').addEventListener('click', () => {
    if (!pending) return;
    if (input.value !== pending.source) { status.textContent = '台本が変更されています。もう一度変更内容を確認してください。'; section.hidden = true; pending = null; return; }
    backup = { source: input.value, output: pending.text };
    input.value = pending.text;
    status.textContent = `${pending.changes.length}行を整形しました。`;
    undo.disabled = false;
    section.hidden = true;
    pending = null;
  });
  document.getElementById('cancelButton').addEventListener('click', () => { pending = null; section.hidden = true; status.textContent = 'キャンセルしました。'; });
  undo.addEventListener('click', () => {
    if (!backup) return;
    if (input.value !== backup.output && !confirm('整形後の編集も取り消して元に戻しますか？')) return;
    input.value = backup.source;
    backup = null;
    pending = null;
    undo.disabled = true;
    section.hidden = true;
    status.textContent = '元に戻しました。';
  });
  document.getElementById('copyButton').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(input.value); status.textContent = 'コピーしました。'; }
    catch { status.textContent = 'コピーできませんでした。台本欄を選択してコピーしてください。'; }
  });
}
