// ホ盾食堂さん用。素材の定義をすべて集めてから、元の記号番号で参照を引く。
function formatHotateAdlibs(source) {
  const parts = source.split(/(\r\n|\n|\r)/);
  const definitions = new Map();
  const counts = new Map();
  const references = [];
  const changes = [], errors = [], skipped = [];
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

    const star = line.match(/^([\s\u200b]*[＊*])[\s\u200b]*(.*)$/);
    const loop = line.match(/^([\s\u200b]*[（(]\s*(?:[^｜|：:（）()]+[｜|]\s*)?ループ\s*[：:])[\s\u200b]*[＊*]?[\s\u200b]*(.*?)([\s\u200b]*(?:ここから|ここまで|中断|再開)?[\s\u200b]*[）)][\s\u200b]*)$/);
    if (!star && !loop) continue;
    const [, head, body, tail = ''] = star || loop;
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
    const originals = source.split(/\r\n|\n|\r/);
    originals.forEach((before, index) => {
      const after = parts[index * 2];
      if (after !== before) changes.push({ line: index + 1, before, after });
    });
  }
  return { text: parts.join(''), changes, definitions: [...definitions.values()], counts,
    referenceCount: references.length, errors, skipped };
}

if (typeof module !== 'undefined') module.exports = formatHotateAdlibs;
