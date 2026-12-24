(function () {
  'use strict';
  const F = window.ScriptFormatter;
  const $ = id => document.getElementById(id);
  let rows = [], result = null, nextId = 0, generation = 0, busy = false, importErrors = [];
  let inputKind = null;
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };

  function invalidate() {
    result = null;
    $('downloads').hidden = true;
    $('preview-section').hidden = true;
    $('preview-section').open = false;
    $('preview').value = '';
    $('result-status').className = 'result-status';
    $('result-status').textContent = rows.length ? '内容を確認し、「結合・本文を検証」を押してください。' : 'ファイルの選択を待っています。';
  }
  function tracksChanged() {
    $('allow-gaps').checked = false;
    invalidate();
  }
  function setBusy(value) {
    busy = value;
    for (const id of ['choose-files', 'choose-folder']) $(id).disabled = value;
    $('demo').disabled = value || rows.length > 0;
    $('prepare').disabled = value || !rows.length;
  }
  function select(options, value, label, onChange) {
    const node = el('select'); node.setAttribute('aria-label', label);
    for (const [v, text] of options) { const option = el('option', '', text); option.value = v; node.append(option); }
    node.value = value; node.addEventListener('change', () => onChange(node.value)); return node;
  }
  function field(label, control) { const node = el('label', 'field', label); node.append(control); return node; }
  async function decodeRow(row) {
    row.error = null; row.confirmed = false;
    try {
      const decoded = row.word ? await F.readWord(row.bytes, row.name) : F.decodeBytes(row.bytes, row.encodingChoice);
      row.text = decoded.text; row.encoding = decoded.encoding;
      row.analysis = F.inspect(row.text, row.name);
      row.candidateIndex = row.analysis.candidates.length > 1 ? 'pending'
        : row.analysis.candidates.length === 1 ? 0 : null;
      row.number = row.analysis.candidates[row.candidateIndex]?.number ?? row.analysis.filenameNumber ?? '';
    } catch (error) { row.error = error.message; row.text = null; row.analysis = null; }
  }
  function makeInput(row) { return { name: row.name, text: row.text, encoding: row.encoding, number: row.number, candidateIndex: row.candidateIndex, confirmed: row.confirmed }; }
  function render() {
    $('file-list').replaceChildren();
    $('empty-state').hidden = !!rows.length;
    $('word-note').hidden = inputKind !== 'Word' || !rows.length;
    $('clear').disabled = !rows.length && !importErrors.length;
    $('demo').disabled = busy || rows.length > 0 || importErrors.length > 0;
    $('prepare').disabled = busy || !rows.length;
    $('count').textContent = `${rows.length} トラック`;
    for (const row of rows) {
      const box = el('article', 'file-row');
      const top = el('div', 'file-row-top');
      const names = el('div'); names.append(el('p', 'file-title', row.name));
      if (row.path !== row.name) names.append(el('p', 'file-path', row.path));
      const remove = el('button', 'text-button', '外す'); remove.type = 'button'; remove.setAttribute('aria-label', `${row.name}を外す`);
      remove.addEventListener('click', () => {
        rows = rows.filter(r => r.id !== row.id);
        if (!rows.length && !importErrors.length) inputKind = null;
        if (!importErrors.length) $('import-status').textContent = '';
        tracksChanged();
        render();
      });
      top.append(names, remove); box.append(top);
      const fields = el('div', 'file-fields');
      const number = el('input'); number.type = 'number'; number.min = '1'; number.max = '9999'; number.step = '1'; number.value = row.number ?? ''; number.disabled = !!row.error;
      number.setAttribute('aria-label', `${row.name}のトラック番号`);
      const state = el('p', 'file-state');
      const refreshState = () => {
        state.className = 'file-state';
        confirmLabel.hidden = !row.confirmed;
        if (row.error) { state.classList.add('error'); state.textContent = row.error; return; }
        if (row.candidateIndex === 'pending') {
          state.classList.add('warning');
          state.textContent = '候補が複数あります。変更する見出しを選んでください。';
          return;
        }
        try { F.planFile(makeInput(row)); state.textContent = row.confirmed ? '変更範囲を確認済み' : '先頭の見出しを検出・本文はそのまま保持'; }
        catch (error) { confirmLabel.hidden = !number.validity.valid || !number.value; state.classList.add('warning'); state.textContent = error.message; }
      };
      number.addEventListener('input', () => {
        row.number = number.value;
        row.confirmed = checkbox.checked = false;
        tracksChanged();
        refreshState();
      });
      fields.append(field('トラック番号', number));
      if (row.word) {
        const format = el('input');
        format.value = /\.docx$/i.test(row.name) ? 'Word（.docx）' : 'Word（.doc）';
        format.readOnly = true;
        fields.append(field('ファイル形式', format));
      } else {
        const encoding = select([
          ['auto', '自動（UTF-8 / BOM）'], ['utf-8', 'UTF-8'], ['shift_jis', 'Shift_JIS'],
          ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE']
        ], row.encodingChoice, `${row.name}の文字コード`, async value => {
          row.encodingChoice = value;
          tracksChanged();
          await decodeRow(row);
          render();
        });
        fields.append(field('文字コード', encoding));
      }
      const options = [['none', '見出しを追加・全内容を保持']];
      if (row.candidateIndex === 'pending') options.unshift(['pending', '見出しを選んでください']);
      row.analysis?.candidates.forEach((c, i) => options.push([String(i), `${c.line}行目：${c.label}`]));
      const heading = select(options, row.candidateIndex === null ? 'none' : String(row.candidateIndex), `${row.name}の変更する見出し`, value => {
        row.candidateIndex = value === 'none' ? null : Number(value); row.confirmed = false;
        if (row.candidateIndex !== null) row.number = row.analysis.candidates[row.candidateIndex].number;
        tracksChanged();
        render();
      });
      if (row.candidateIndex === 'pending') heading.options[0].disabled = true;
      heading.disabled = !!row.error;
      fields.append(field('変更する見出し', heading)); box.append(fields);
      if (!row.error && row.candidateIndex !== 'pending') {
        const candidate = row.analysis.candidates[row.candidateIndex];
        const details = el('details'); details.append(el('summary', '', '置き換える範囲を見る'));
        details.append(el('pre', 'heading-preview', candidate?.original ?? '置き換えなし。ファイルの先頭に見出しを追加します。'));
        details.append(el('p', 'help', 'ここに表示した範囲だけを変更します。複数トラックを含むファイルは、1トラックずつに分けて取り込んでください。'));
        box.append(details);
      }
      const confirmLabel = el('label', 'check-option');
      const checkbox = el('input'); checkbox.type = 'checkbox'; checkbox.checked = row.confirmed; checkbox.disabled = !!row.error;
      checkbox.addEventListener('change', () => { row.confirmed = checkbox.checked; invalidate(); refreshState(); });
      confirmLabel.append(checkbox, document.createTextNode('変更範囲と番号を確認しました'));
      box.append(confirmLabel, state); refreshState(); $('file-list').append(box);
    }
  }

  async function ingest(files) {
    if (busy) return;
    // 選択順や追加のタイミングにかかわらず、TXTがある場合はWordを開かない。
    const batch = Array.from(files).filter(file => !/^(?:~\$|\._)/.test(file.name));
    const txt = batch.filter(file => /\.txt$/i.test(file.name));
    const word = batch.filter(file => /\.docx?$/i.test(file.name));
    const useTxt = txt.length > 0 || inputKind === 'TXT';
    const selected = useTxt ? txt : word;
    $('import-status').className = 'help';
    if (!selected.length) {
      $('import-status').textContent = word.length
        ? `TXTを優先しているため、Word ${word.length}件を除外しました。`
        : 'TXTまたはWord（.docx・.doc）を選んでください。';
      return;
    }
    const removed = useTxt && inputKind === 'Word' ? rows.length : 0;
    if (useTxt && inputKind === 'Word') {
      rows = [];
      importErrors = [];
    }
    inputKind = useTxt ? 'TXT' : 'Word';
    const current = generation;
    tracksChanged();
    setBusy(true);
    $('import-status').textContent = `${inputKind}を読み込んでいます…`;
    let duplicates = 0, imported = 0;
    const errors = [];
    try {
      for (const file of selected) {
        if (current !== generation) return;
        const path = file.webkitRelativePath || file.name;
        if (file.size > F.MAX_FILE_BYTES || rows.reduce((s, r) => s + r.size, 0) + file.size > F.MAX_TOTAL_BYTES) {
          errors.push(`${file.name}：サイズ上限を超えているため取り込めません。`); continue;
        }
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (current !== generation) return;
          if (rows.some(r => r.path === path && r.bytes.length === bytes.length && r.bytes.every((b, i) => b === bytes[i]))) { duplicates++; continue; }
          const row = { id: nextId++, name: file.name, path, size: file.size,
            bytes, word: !useTxt, encodingChoice: 'auto', candidateIndex: null };
          await decodeRow(row);
          if (current !== generation) return;
          if (row.word && row.text) {
            row.size = Math.max(row.size, new TextEncoder().encode(row.text).length);
            if (rows.reduce((s, r) => s + r.size, 0) + row.size > F.MAX_TOTAL_BYTES) {
              errors.push(`${file.name}：本文の合計がサイズ上限を超えています。`); continue;
            }
          }
          rows.push(row); imported++;
        } catch { errors.push(`${file.name}：読み取りに失敗しました。`); }
      }
      if (current !== generation) return;
      rows.sort((a, b) => (Number(a.number) || Infinity) - (Number(b.number) || Infinity) || a.name.localeCompare(b.name, 'ja', { numeric: true }));
      importErrors.push(...errors);
      const messages = [`${inputKind}を${imported}件追加しました。`];
      if (useTxt && word.length + removed) messages.push(`TXTを優先し、Word ${word.length + removed}件を除外しました。`);
      if (duplicates) messages.push(`取込済みの${duplicates}件を除外しました。`);
      if (importErrors.length) messages.push(...importErrors, '「すべて外す」で取り込みをやり直してください。');
      $('import-status').textContent = messages.join('\n');
      $('import-status').className = importErrors.length ? 'help error' : 'help';
    } finally {
      if (current === generation) {
        setBusy(false);
        invalidate();
        render();
      }
    }
  }

  function save(bytes, name, type) {
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const anchor = el('a'); anchor.href = url; anchor.download = name;
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function outputName() {
    let name = $('output-name').value.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '台本_統合';
    if (!/\.txt$/i.test(name)) name += '.txt';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = '_' + name;
    return name;
  }
  $('choose-files').addEventListener('click', () => $('files').click());
  $('choose-folder').addEventListener('click', () => $('folder').click());
  for (const id of ['files', 'folder']) $(id).addEventListener('change', async event => { await ingest(event.target.files); event.target.value = ''; });
  const drop = $('dropzone');
  window.addEventListener('dragover', event => event.preventDefault());
  window.addEventListener('drop', event => event.preventDefault());
  drop.addEventListener('dragover', event => { event.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', event => {
    event.preventDefault(); drop.classList.remove('dragover');
    if (Array.from(event.dataTransfer.items || []).some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
      $('import-status').className = 'help error'; $('import-status').textContent = 'フォルダは「フォルダを選ぶ」ボタンから取り込んでください。'; return;
    }
    ingest(event.dataTransfer.files);
  });
  function clearFiles() {
    generation++;
    rows = []; importErrors = []; inputKind = null;
    $('files').value = $('folder').value = '';
    $('allow-gaps').checked = false;
    $('output-name').value = $('output-name').defaultValue;
    $('import-status').textContent = '';
    $('import-status').className = 'help';
    setBusy(false); invalidate(); render();
  }
  $('clear').addEventListener('click', clearFiles);
  window.addEventListener('pagehide', clearFiles);
  $('allow-gaps').addEventListener('change', invalidate);
  $('demo').addEventListener('click', async () => {
    generation++; rows = []; importErrors = []; invalidate();
    const one = '=========\nTrack01 はじまり\n=========\n\n「おはよう。」\n　窓を開ける。\n';
    const two = '========================\nTrack 02 続き\n========================\n\ntrack01の続き、という説明は本文のまま。\n「また明日。」\n';
    await ingest([new File([two], 'sample track 02.txt'), new File([one], 'sample track 01.txt')]);
    $('import-status').textContent = 'サンプル2件を読み込みました。実際の納品物を使うときは「すべて外す」を押してください。';
  });
  $('prepare').addEventListener('click', () => {
    invalidate();
    try {
      if (importErrors.length) throw new Error('取り込めなかった台本があります。「すべて外す」で取り込みをやり直してください。');
      const invalid = rows.find(row => row.error); if (invalid) throw new Error(`${invalid.name}：${invalid.error}`);
      if (rows.some(row => row.candidateIndex === 'pending')) throw new Error('候補が複数あるファイルの見出しを選んでください。');
      result = F.merge(rows.map(makeInput), { allowGaps: $('allow-gaps').checked });
      $('result-status').className = 'result-status success';
      const source = inputKind === 'Word' ? 'Wordから抽出した本文' : '元のTXT本文';
      $('result-status').textContent = `${result.plans.length}トラックを番号順に結合しました。\n見出し以外の文字・空白・改行が${source}と一致しています。`;
      $('downloads').hidden = false; $('preview-section').hidden = false; $('preview').value = result.text;
    } catch (error) { $('result-status').className = 'result-status error'; $('result-status').textContent = error.message; }
  });
  $('download').addEventListener('click', () => { if (result?.verified) save(result.bytes, outputName(), 'text/plain;charset=utf-8'); });
  $('download-report').addEventListener('click', () => {
    if (result?.verified) save(new TextEncoder().encode(JSON.stringify(F.report(result), null, 2) + '\n'), outputName().replace(/\.txt$/i, '_検証.json'), 'application/json');
  });
  render();
})();
