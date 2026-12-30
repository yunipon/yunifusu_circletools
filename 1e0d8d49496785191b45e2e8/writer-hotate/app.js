(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const input = $('scriptInput');
  const status = $('status');
  let pending = null;
  let backup = null;
  let fileText = null;

  function resetPreview(message = '') {
    pending = null;
    $('previewSection').hidden = true;
    $('mapping').value = $('changeList').value = '';
    $('blankList').value = $('headingList').value = '';
    $('issues').textContent = '';
    status.textContent = message;
  }

  input.addEventListener('input', () => {
    fileText = null;
    $('downloadButton').disabled = true;
    resetPreview();
  });

  $('chooseFile').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || (input.value && !confirm('入力中の台本を読み込んだ内容で置き換えますか？'))) return;
    resetPreview('読み込んでいます…');
    const controls = document.querySelectorAll('button');
    const enabled = [...controls].filter(button => !button.disabled);
    enabled.forEach(button => button.disabled = true);
    input.readOnly = true;
    try {
      if (!/\.(?:txt|docx?)$/i.test(file.name)) throw new Error('WordかTXTファイルを選んでください。');
      if (file.size > ScriptFormatter.MAX_FILE_BYTES) throw new Error('ファイルは20MBまでです。');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = /\.txt$/i.test(file.name)
        ? ScriptFormatter.decodeBytes(bytes)
        : await ScriptFormatter.readWord(bytes, file.name);
      fileText = input.value = result.text;
      backup = null;
      status.textContent = '台本を読み込みました。「変更内容を確認」を押してください。';
    } catch (error) {
      status.textContent = '';
      $('issues').textContent = error.message;
    } finally {
      enabled.forEach(button => button.disabled = false);
      input.readOnly = false;
      $('undoButton').disabled = !backup;
      $('downloadButton').disabled = !backup || input.value !== backup.display;
    }
  });

  $('previewButton').addEventListener('click', () => {
    resetPreview();
    const source = fileText ?? input.value;
    if (!source.trim()) { status.textContent = '台本を入力してください。'; return; }
    const plan = formatHotateAdlibs(source);
    const counts = [...plan.counts].map(([prefix, n]) => prefix + ' ' + n + '件').join('、');
    const summary = '定義 ' + plan.definitions.length + '件' + (counts ? '（' + counts + '）' : '')
      + ' ／ ループ参照 ' + plan.referenceCount + '件';
    const issues = [...plan.errors];
    if (plan.skipped.length) issues.push('番号を判別できず、振り直しを省いた行：' + plan.skipped.join('、'));
    $('issues').textContent = issues.join('\n');
    if (plan.errors.length) {
      status.textContent = summary + '\n参照を確認できないため適用を止めました。台本を修正して再確認してください。';
      return;
    }
    if (!plan.changes.length && !plan.blankRuns.length && !plan.headings.length) { status.textContent = summary + '\n変更する箇所はありません。'; return; }

    pending = { source, display: input.value, plan };
    status.textContent = summary + ' ／ 番号・表記変更 ' + plan.changes.length + '行'
      + '（うち閉じ括弧の全角化 ' + plan.closingCount + '件）'
      + '\nトラック見出し ' + plan.headings.length + '件を3行に統一'
      + '\n連続する空白行 ' + plan.blankRuns.length + 'か所を各1行に整理（' + plan.removedBlankLines + '行削除）';
    $('numberPreview').hidden = !plan.changes.length;
    $('headingPreview').hidden = !plan.headings.length;
    $('headingList').value = plan.headings.map(h =>
      h.line + '〜' + h.endLine + '行目\n変更前\n' + h.before + '\n変更後\n' + h.after
    ).join('\n\n');
    $('blankPreview').hidden = !plan.blankRuns.length;
    $('blankList').value = plan.blankRuns.map(run =>
      run.line + '〜' + (run.line + run.count - 1) + '行目　空白' + run.count + '行 → 1行'
    ).join('\n');
    $('mapping').value = plan.definitions.filter(def => def.oldId !== def.newId).map(def =>
      def.lineNo + '行目　' + def.oldId + ' → ' + def.newId + '　参照 ' + def.refs + '件　' + def.label
    ).join('\n') || '番号の変更はありません。表記のみ整えます。';
    $('changeList').value = plan.changes.map(change =>
      change.line + '行目\n変更前：' + change.before + '\n変更後：' + change.after
    ).join('\n\n');
    $('previewSection').hidden = false;
  });

  $('applyButton').addEventListener('click', () => {
    if (!pending || pending.display !== input.value) return resetPreview('変更内容を再確認してください。');
    const { source, plan } = pending;
    fileText = input.value = plan.text;
    backup = { source, display: input.value };
    $('undoButton').disabled = $('downloadButton').disabled = false;
    resetPreview('整形しました。番号・表記変更 ' + plan.changes.length + '行 ／ トラック見出し ' + plan.headings.length + '件 ／ 空白行削除 ' + plan.removedBlankLines + '行');
  });
  $('cancelButton').addEventListener('click', () => resetPreview('キャンセルしました。'));
  $('undoButton').addEventListener('click', () => {
    if (!backup || (input.value !== backup.display && !confirm('整形後の編集も取り消して元に戻しますか？'))) return;
    fileText = input.value = backup.source;
    backup = null;
    $('undoButton').disabled = $('downloadButton').disabled = true;
    resetPreview('元に戻しました。');
  });
  $('copyButton').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(input.value); status.textContent = 'コピーしました。'; }
    catch { status.textContent = '台本欄を選択してコピーしてください。'; }
  });
  $('downloadButton').addEventListener('click', () => {
    if (!backup || input.value !== backup.display) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob(['\ufeff', fileText], { type: 'text/plain;charset=utf-8' }));
    link.href = url;
    link.download = '台本_整形済み.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  window.addEventListener('pagehide', () => {
    input.value = '';
    fileText = backup = null;
    $('undoButton').disabled = $('downloadButton').disabled = true;
    resetPreview();
  });
})();
