// parts は本文行と改行コードが交互に並ぶ。囲み内に本文らしい行があれば見出しを残す。
function readHotateHeading(parts, start) {
  const trim = line => line.replace(/[\u200b\ufeff]/g, '').trim();
  const border = /^[＝=]{3,}$/;
  let i = start + 2;
  while (i < parts.length && !trim(parts[i])) i += 2;
  if (i >= parts.length) return null;
  const title = trim(parts[i]);
  if (title.includes('%%%')) return null;
  const numbered = title.match(/^(?:トラック|track|tr)\s*([0-9０-９]+)/i);
  const bonus = /^(?:(?:トラック|track|tr)\s*)?[☆★\s]*(?:bonus\b|ボーナス|特典)/i;
  const label = numbered ? 'トラック' + numbered[1] : bonus.test(title) ? 'トラック特典' : '';
  if (!label) return null;

  const rule = '＝'.repeat(24);
  const after = rule + parts[start + 1] + label + parts[i + 1] + rule;
  for (i += 2; i < parts.length; i += 2) {
    const line = trim(parts[i]);
    if (border.test(line)) {
      return { line: start / 2 + 1, endLine: i / 2 + 1, before: parts.slice(start, i + 1).join(''), after };
    }
    if (line && (!/^[（(].*[）)]$/.test(line) || /%%%|ループ\s*[：:]|[｜|]/.test(line))) return null;
  }
  return null;
}

// ホ盾食堂さん用。素材の定義をすべて集めてから、元の記号番号で参照を引く。
function formatHotateAdlibs(source) {
  const parts = source.split(/(\r\n|\n|\r)/);
  const definitions = new Map();
  const counts = new Map();
  const references = [];
  const loopClosings = [], headings = [];
  const changes = [], errors = [], skipped = [], blankRuns = [];
  let removedBlankLines = 0;
  const codePattern = /[A-Za-zＡ-Ｚａ-ｚ]+(?:(?:[0-9０-９]+|[☆★])[-－‐‑–—−ー])?[0-9０-９]+/g;
  const normalize = code => code.normalize('NFKC').toUpperCase().replace(/[‐‑–—−ー]/g, '-');
  let comment = false;

  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i];
    const lineNo = i / 2 + 1;
    const markers = line.match(/%%%/g);
    if (markers) {
      if (markers.length % 2) comment = !comment;
      continue;
    }
    if (comment) continue;

    if (/^[\s\u200b]*[＝=]{3,}[\s\u200b]*$/.test(line)) {
      const heading = readHotateHeading(parts, i);
      if (heading) {
        if (heading.before !== heading.after) headings.push(heading);
        i = (heading.endLine - 1) * 2;
      }
      continue;
    }

    const star = line.match(/^([\s\u200b]*[＊*])[\s\u200b]*(.*)$/);
    const loop = line.match(/^([\s\u200b]*[（(]\s*(?:[^｜|：:（）()]+[｜|]\s*)?ループ\s*[：:])[\s\u200b]*[＊*]?[\s\u200b]*(.*?)([\s\u200b]*(?:ここから|ここまで|中断|再開)?[\s\u200b]*[）)][\s\u200b]*)$/);
    if (!star && !loop) continue;
    const [, head, body, tail = ''] = star || loop;
    if (loop && tail.includes(')')) loopClosings.push(i);
    const matches = [...body.matchAll(codePattern)];
    if (!matches.length) {
      skipped.push(lineNo);
      continue;
    }
    if (matches.length > 1) {
      errors.push(lineNo + '行目：素材番号が複数あり、どれを使うか判断できません。');
      continue;
    }

    const token = matches[0];
    const oldId = normalize(token[0]);
    const before = body.slice(0, token.index);
    const after = body.slice(token.index + token[0].length);
    const label = (before + after).replace(/^[\s\u200b]+|[\s\u200b]+$/g, '');
    const item = { i, lineNo, head, oldId, label, tail };
    if (loop) {
      references.push(item);
      continue;
    }
    if (definitions.has(oldId)) {
      errors.push(lineNo + '行目：' + oldId + ' が' + definitions.get(oldId).lineNo + '行目の定義と重複しています。');
      continue;
    }
    const prefix = oldId.match(/^[A-Z]+/)[0];
    const number = (counts.get(prefix) || 0) + 1;
    counts.set(prefix, number);
    definitions.set(oldId, { ...item, newId: prefix + number, refs: 0 });
  }

  for (const ref of references) {
    const def = definitions.get(ref.oldId);
    if (!def) errors.push(ref.lineNo + '行目：' + ref.oldId + ' の「＊」定義が見つかりません。');
    else def.refs++;
  }
  // 一部だけの適用は参照先を変えてしまうため、問題があれば元の台本を返す。
  if (!errors.length) {
    for (const def of definitions.values()) {
      parts[def.i] = def.head + def.newId + (def.label ? '　' + def.label : '');
    }
    for (const ref of references) {
      parts[ref.i] = ref.head + definitions.get(ref.oldId).newId + ref.label + ref.tail;
    }
    for (const i of loopClosings) {
      parts[i] = parts[i].replace(/\)([\s\u200b]*)$/, '）$1');
    }
    // 元の行番号で変更箇所を記録し、空白行は各まとまりの先頭だけを残す。
    const originals = source.split(/\r\n|\n|\r/);
    let blanks = 0, nextHeading = 0;
    for (let index = 0; index < originals.length; index++) {
      const heading = headings[nextHeading];
      if (heading && heading.line === index + 1) {
        parts[index * 2] = heading.after;
        parts.fill('', index * 2 + 1, heading.endLine * 2 - 1);
        index = heading.endLine - 1;
        nextHeading++;
        blanks = 0;
        continue;
      }
      const before = originals[index];
      blanks = /^[\s\u200b]*$/.test(before) ? blanks + 1 : 0;
      if (blanks > 1) {
        if (blanks === 2) blankRuns.push({ line: index, count: 1 });
        blankRuns[blankRuns.length - 1].count++;
        removedBlankLines++;
        parts[index * 2 - 1] = parts[index * 2] = '';
        continue;
      }
      const after = parts[index * 2];
      if (after !== before) changes.push({ line: index + 1, before, after });
    }
  }
  return { text: parts.join(''), changes, definitions: [...definitions.values()], counts,
    referenceCount: references.length, errors, skipped, blankRuns, removedBlankLines,
    headings: errors.length ? [] : headings, closingCount: errors.length ? 0 : loopClosings.length };
}

if (typeof module !== 'undefined') module.exports = formatHotateAdlibs;
