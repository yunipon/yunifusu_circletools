function findLongStageDirections(source, minimum = 32) {
  const results = [];
  let insideComment = false;
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ja', { granularity: 'grapheme' }) : null;
  source.split(/\r?\n/).forEach((line, index) => {
    const text = line.replace(/^[\s\u200B]+/, '').trimEnd();
    if (text.includes('%%%')) {
      if ((text.match(/%%%/g) || []).length % 2) insideComment = !insideComment;
      return;
    }
    if (insideComment || !/^(?:\/\/|[◆■◇□※＊（(【\[《〔])/.test(text)) return;
    const length = segmenter ? Array.from(segmenter.segment(text)).length : Array.from(text).length;
    if (length >= minimum) results.push({ line: index + 1, length, text });
  });
  return results;
}

function planAudioPositionCompletion(source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  let insideComment = false;
  const records = source.split(/\r?\n/).map((raw, index) => {
    const text = raw.replace(/^[\s\u200B]+/, '').trimEnd();
    const comment = insideComment || text.includes('%%%');
    if ((text.match(/%%%/g) || []).length % 2) insideComment = !insideComment;
    return { raw, text, comment, line: index + 1 };
  });
  const isTrack = text => /^(?:トラック|track|tr|特典|bonus|ボーナス|小説)/i.test(text.normalize('NFKC'));
  const isBorder = text => /^[＝=]{3,}$/.test(text);
  const speakerOf = text => text.match(/^\/\/([^：:\t\n]+)[：:]/)?.[1].trim();
  const audioOf = text => text.match(/^◇音声[：:](.*)$/);
  const previous = new Map();
  const changes = [];
  const warnings = [];
  const output = [];
  let speaker = '';
  records.forEach((record, index) => {
    output.push(record.raw);
    if (record.comment) return;
    if (isTrack(record.text)) { previous.clear(); speaker = ''; return; }
    const name = speakerOf(record.text);
    if (name) {
      speaker = name;
      let openingAudio = null;
      for (let next = index + 1; next < records.length; next++) {
        const candidate = records[next];
        if (candidate.comment || !candidate.text) continue;
        if (speakerOf(candidate.text) || isTrack(candidate.text) || isBorder(candidate.text)) break;
        const audio = audioOf(candidate.text);
        if (audio) { openingAudio = audio; break; }
        // 演技・SE等の指示は順番を問わない。本文・アドリブ開始後の音声は先読みしない。
        if (!/^[□◆■※《]/.test(candidate.text)) break;
      }
      if (openingAudio) {
        if (!openingAudio[1].trim()) warnings.push({ line: record.line, name, reason: '冒頭の音声指定が空です' });
      } else if (previous.has(name)) {
        const audio = previous.get(name);
        output.push(audio);
        changes.push({ line: record.line, name, audio });
      } else {
        warnings.push({ line: record.line, name, reason: '同じトラック内に過去の音声指定がありません' });
      }
      return;
    }
    const audio = audioOf(record.text);
    if (audio && speaker && audio[1].trim()) previous.set(speaker, record.raw);
  });
  return { text: output.join(newline), changes, warnings };
}

function planAudioBeforeActing(source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const changes = [];
  let insideComment = false;
  const clean = line => line.replace(/^[\s\u200B]+/, '').trimEnd();
  for (let index = 0; index < lines.length; index++) {
    const text = clean(lines[index]);
    if (text.includes('%%%')) {
      if ((text.match(/%%%/g) || []).length % 2) insideComment = !insideComment;
      continue;
    }
    if (insideComment || !/^□演技[：:]/.test(text) || index + 1 >= lines.length) continue;
    if (!/^◇音声[：:]/.test(clean(lines[index + 1])) || lines[index + 1].includes('%%%')) continue;
    const before = lines.slice(index, index + 2).join(newline);
    [lines[index], lines[index + 1]] = [lines[index + 1], lines[index]];
    changes.push({ line: index + 1, before, after: lines.slice(index, index + 2).join(newline) });
    index++;
  }
  return { text: lines.join(newline), changes };
}

if (typeof document !== 'undefined') {
  const scriptInput = document.getElementById('scriptInput');
  const preview = document.getElementById('audioCompletionPreview');
  const completionStatus = document.getElementById('audioCompletionStatus');
  const apply = document.getElementById('applyAudioCompletion');
  const undo = document.getElementById('undoAudioCompletion');
  let pending = null;
  let backup = null;
  let orderPending = null;
  let orderBackup = null;
  const orderPreview = document.getElementById('audioOrderPreview');
  const orderStatus = document.getElementById('audioOrderStatus');
  const orderUndo = document.getElementById('undoAudioOrder');
  document.getElementById('previewAudioOrder').addEventListener('click', () => {
    orderPending = { source: scriptInput.value, ...planAudioBeforeActing(scriptInput.value) };
    orderStatus.textContent = `並べ替え候補：${orderPending.changes.length}件`;
    document.getElementById('audioOrderList').value = orderPending.changes.map(item => `${item.line}行目\n変更前：\n${item.before}\n変更後：\n${item.after}`).join('\n\n') || '変更する箇所はありません。';
    document.getElementById('applyAudioOrder').disabled = !orderPending.changes.length;
    orderPreview.hidden = false;
  });
  document.getElementById('applyAudioOrder').addEventListener('click', () => {
    if (!orderPending || !orderPending.changes.length) return;
    if (scriptInput.value !== orderPending.source) {
      orderStatus.textContent = '台本が変更されています。もう一度確認してください。';
      orderPending = null; orderPreview.hidden = true; return;
    }
    orderBackup = { source: orderPending.source, output: orderPending.text };
    scriptInput.value = orderPending.text;
    orderStatus.textContent = `${orderPending.changes.length}件の音声指示を演技指示の前にしました。`;
    orderUndo.disabled = false; orderPreview.hidden = true; orderPending = null;
  });
  document.getElementById('cancelAudioOrder').addEventListener('click', () => {
    orderPending = null; orderPreview.hidden = true; orderStatus.textContent = 'キャンセルしました。';
  });
  orderUndo.addEventListener('click', () => {
    if (!orderBackup || (scriptInput.value !== orderBackup.output && !confirm('並べ替え後の編集も取り消して元に戻しますか？'))) return;
    scriptInput.value = orderBackup.source;
    orderBackup = null; orderPending = null; orderPreview.hidden = true; orderUndo.disabled = true;
    orderStatus.textContent = '元に戻しました。';
  });
  document.getElementById('previewAudioCompletion').addEventListener('click', () => {
    if (!scriptInput.value.trim()) { completionStatus.textContent = '台本を入力してください。'; return; }
    pending = { source: scriptInput.value, ...planAudioPositionCompletion(scriptInput.value) };
    document.getElementById('audioCompletionList').value = [
      ...pending.changes.map(item => `${item.line}行目：//${item.name}：の直後に追加\n${item.audio}`),
      ...pending.warnings.map(item => `【要確認】${item.line}行目：${item.name}\n${item.reason}`)
    ].join('\n\n') || '補完が必要な箇所はありません。';
    completionStatus.textContent = `補完候補：${pending.changes.length}件／要確認：${pending.warnings.length}件`;
    apply.disabled = !pending.changes.length;
    preview.hidden = false;
  });
  apply.addEventListener('click', () => {
    if (!pending || !pending.changes.length) return;
    if (scriptInput.value !== pending.source) {
      completionStatus.textContent = '台本が変更されています。もう一度補完内容を確認してください。';
      pending = null; preview.hidden = true; return;
    }
    backup = { source: pending.source, output: pending.text };
    scriptInput.value = pending.text;
    completionStatus.textContent = `${pending.changes.length}件補完しました。要確認：${pending.warnings.length}件`;
    undo.disabled = false;
    preview.hidden = true;
    pending = null;
  });
  document.getElementById('cancelAudioCompletion').addEventListener('click', () => {
    pending = null; preview.hidden = true; completionStatus.textContent = 'キャンセルしました。';
  });
  undo.addEventListener('click', () => {
    if (!backup || (scriptInput.value !== backup.output && !confirm('補完後の編集も取り消して元に戻しますか？'))) return;
    scriptInput.value = backup.source;
    backup = null; pending = null; preview.hidden = true; undo.disabled = true;
    completionStatus.textContent = '元に戻しました。';
  });
  document.getElementById('checkDirectionsButton').addEventListener('click', () => {
    const input = document.getElementById('scriptInput');
    const results = document.getElementById('directionResults');
    const status = document.getElementById('status');
    if (!input.value.trim()) {
      results.value = '';
      status.textContent = '台本を入力してください。';
      return;
    }
    const items = findLongStageDirections(input.value);
    status.textContent = `32文字以上のト書き：${items.length}件`;
    results.value = items.length ? items.map(item => `${item.line}行目｜${item.length}文字\n${item.text}`).join('\n\n')
      : '32文字以上のト書きはありません。';
  });
}
