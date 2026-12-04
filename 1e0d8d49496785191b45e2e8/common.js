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

if (typeof document !== 'undefined') {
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
