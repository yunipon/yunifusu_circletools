/* Browser + Node.js shared, dependency-free formatting engine. */
(function (root) {
  'use strict';
  const BORDER = '＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝';
  const MAX_FILE_BYTES = 20 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
  const fail = message => { throw new Error(message); };

  function decodeBytes(bytes, encoding = 'auto') {
    if (!(bytes instanceof Uint8Array)) fail('ファイルの読み取りに失敗しました。');
    if (bytes.length > MAX_FILE_BYTES) fail('1ファイルは20MBまでです。');
    let label = encoding;
    if (encoding === 'auto') {
      label = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
        : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    }
    if (!['utf-8', 'utf-16le', 'utf-16be', 'shift_jis'].includes(label)) fail('未対応の文字コードです。');
    let text;
    try { text = new TextDecoder(label, { fatal: true }).decode(bytes); }
    catch { fail('文字コードを読み取れません。文字コードを選び直してください（古いWindowsのTXTはShift_JISの場合があります）。'); }
    if (text.includes('\0')) fail('NUL文字が含まれています。TXTと文字コードを確認してください。');
    if (!text.trim()) fail('本文のない空のTXTです。');
    return { text, encoding: label };
  }

  function linesOf(text) {
    const result = [];
    const pattern = /([^\r\n]*)(\r\n|\r|\n|$)/g;
    let m;
    while ((m = pattern.exec(text)) && m[0].length) {
      result.push({ text: m[1], eol: m[2], start: m.index, end: m.index + m[1].length });
    }
    return result;
  }

  function trackNumber(text, filename = false) {
    const normalized = text.normalize('NFKC');
    const pattern = filename
      ? /(?:^|[\s_\-])(?:トラック|track|tr)\s*([0-9]+)(?![0-9])/i
      : /^\s*(?:トラック|track|tr)\s*([0-9]+)(?![0-9])/i;
    const match = normalized.match(pattern);
    if (!match) return null;
    const n = Number(match[1]);
    return Number.isSafeInteger(n) && n > 0 && n <= 9999 ? n : null;
  }

  function inspect(text, name = '') {
    const lines = linesOf(text);
    const isBorder = line => /^[\t 　]*[=＝]{3,}[\t 　]*$/.test(line);
    const candidates = [];
    for (let i = 0; i + 2 < lines.length; i++) {
      const number = trackNumber(lines[i + 1].text);
      if (isBorder(lines[i].text) && number !== null && isBorder(lines[i + 2].text)) {
        candidates.push({ start: lines[i].start, end: lines[i + 2].end,
          number, line: i + 1, kind: 'boxed', label: lines[i + 1].text,
          original: text.slice(lines[i].start, lines[i + 2].end) });
        i += 2;
      }
    }
    const first = lines.findIndex(line => line.text.trim());
    if (first >= 0 && trackNumber(lines[first].text) !== null) {
      candidates.unshift({ start: lines[first].start, end: lines[first].end,
        number: trackNumber(lines[first].text), line: first + 1, kind: 'plain',
        label: lines[first].text, original: lines[first].text });
    }
    const automatic = candidates.length === 1 && candidates[0].kind === 'boxed'
      && !text.slice(0, candidates[0].start).trim() ? 0 : null;
    const filenameNumber = trackNumber(name.replace(/\.(?:txt|docx?)$/i, ''), true);
    return { candidates, automatic, filenameNumber, eol: lines.find(line => line.eol)?.eol || '\n' };
  }

  function planFile(input) {
    const { name, text } = input;
    if (typeof text !== 'string' || !text.trim()) fail(`${name}: 台本の本文が空です。`);
    const analysis = inspect(text, name);
    const index = input.candidateIndex === undefined ? analysis.automatic : input.candidateIndex;
    const candidate = index === null ? null : analysis.candidates[index];
    if (index !== null && !candidate) fail(`${name}: 見出しの選択が無効です。`);
    const number = Number(input.number ?? candidate?.number ?? analysis.filenameNumber);
    if (!Number.isSafeInteger(number) || number < 1 || number > 9999) fail(`${name}: トラック番号を1〜9999で指定してください。`);
    const reasons = [];
    if (index !== analysis.automatic || analysis.automatic === null) reasons.push('見出しの範囲を確認');
    if (!candidate) reasons.push('見出しを新しく追加（元のテキストはすべて保持）');
    if (candidate && candidate.number !== number) reasons.push('元の見出しと番号が異なる');
    if (analysis.filenameNumber !== null && analysis.filenameNumber !== number) reasons.push('ファイル名と番号が異なる');
    if (reasons.length && !input.confirmed) fail(`${name}: ${reasons.join('・')}してください。`);
    const start = candidate?.start ?? 0;
    const end = candidate?.end ?? 0;
    const heading = `${BORDER}${analysis.eol}トラック${String(number).padStart(2, '0')}${analysis.eol}${BORDER}`;
    const replacement = heading + (candidate ? '' : analysis.eol);
    const output = text.slice(0, start) + replacement + text.slice(end);
    const plan = { name, number, input: text, output, start, end, replacement,
      originalHeading: text.slice(start, end), headingLine: candidate?.line ?? null,
      encoding: input.encoding || 'utf-8', eol: analysis.eol, reasons };
    if (!verifyPlan(plan)) fail(`${name}: 本文の一致確認に失敗しました。保存できません。`);
    return plan;
  }

  function verifyPlan(plan, actual = plan.output) {
    return actual.slice(0, plan.start) === plan.input.slice(0, plan.start)
      && actual.slice(plan.start, plan.start + plan.replacement.length) === plan.replacement
      && actual.slice(plan.start + plan.replacement.length) === plan.input.slice(plan.end);
  }

  function merge(inputs, options = {}) {
    if (!inputs.length) fail('TXTまたはWordファイルを選んでください。');
    const plans = inputs.map(planFile).sort((a, b) => a.number - b.number);
    const numbers = plans.map(plan => plan.number);
    if (new Set(numbers).size !== numbers.length) fail('トラック番号が重複しています。重複ファイルを外すか、番号を確認してください。');
    const gaps = [];
    for (let n = numbers[0]; n <= numbers.at(-1); n++) if (!numbers.includes(n)) gaps.push(n);
    if (gaps.length && !options.allowGaps) fail(`欠番があります（${gaps.slice(0, 20).join('、')}${gaps.length > 20 ? '…' : ''}）。確認後「欠番を許可」を選んでください。`);
    let text = '';
    const ranges = [];
    for (let i = 0; i < plans.length; i++) {
      const separator = i ? plans[i - 1].eol.repeat(2) : '';
      text += separator;
      const offset = text.length;
      text += plans[i].output;
      ranges.push({ start: offset, end: text.length, separator });
    }
    // Serialize bytes explicitly; never let the host rewrite line endings.
    const bytes = new TextEncoder().encode('\ufeff' + text);
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (decoded !== text || !plans.every((plan, i) => verifyPlan(plan, decoded.slice(ranges[i].start, ranges[i].end)))) {
      fail('保存データの本文検証に失敗しました。');
    }
    return { text, bytes, plans, ranges, gaps, verified: true };
  }

  function report(result) {
    return { version: 1, outputEncoding: 'UTF-8 BOM', bodyVerified: result.verified,
      note: '見出し以外の文字・空白・改行を照合。Wordは本文をテキスト化した後の内容と比較。ファイル間に直前ファイルの改行を2個追加。BOMは文字コード情報として処理。',
      gaps: result.gaps,
      files: result.plans.map((p, i) => ({ file: p.name, track: p.number, encoding: p.encoding,
        headingLine: p.headingLine, replacedCharacters: p.end - p.start,
        preservedCharacters: p.input.length - (p.end - p.start), bodyVerified: verifyPlan(p),
        outputStart: result.ranges[i].start, outputEnd: result.ranges[i].end,
        review: p.reasons })) };
  }

  const api = { BORDER, MAX_FILE_BYTES, MAX_TOTAL_BYTES, decodeBytes, linesOf, trackNumber, inspect, planFile, verifyPlan, merge, report };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ScriptFormatter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
