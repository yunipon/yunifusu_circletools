const SAMPLE_SCRIPT = `Track01：町での会話

//アオイ：
◇音声：右　上　近く
こんにちは。待たせちゃった？
今日は一緒に出かけよう。

//ミナ：
◇音声：左　上　近く
私もいるよ。どこから行こうか？

【同時　ここから】
//アオイ：
せーの！
//ミナ：
出発！
【同時　ここまで】

Track02：休憩

//ミナ：
◇音声：正面　近く
＊M1　楽しそうな鼻歌　10秒
（ミナ｜ループ：M1鼻歌　ここから）

//アオイ：
◇音声：右　密着
少し休んでから次へ行こう。
飲み物も買ってきたよ。

（ミナ｜ループ：M1鼻歌　ここまで）`;

const elements = {
  input: document.getElementById('scriptInput'),
  analyze: document.getElementById('analyzeBtn'),
  sample: document.getElementById('sampleBtn'),
  clear: document.getElementById('clearBtn'),
  results: document.getElementById('resultArea'),
  summary: document.getElementById('summary'),
  overview: document.getElementById('overview'),
  characterLegend: document.getElementById('characterLegend'),
  trackSelect: document.getElementById('trackSelect'),
  positionTracker: document.getElementById('positionTracker'),
  timeline: document.getElementById('timeline'),
  warnings: document.getElementById('warningPanel'),
  warningList: document.getElementById('warningList')
};

let currentAnalysis = null;
const MAX_SE_COLUMNS = 4;

function allocateSEColumns(rows, lineTracks) {
  let slots = Array(MAX_SE_COLUMNS).fill(null);
  let previousTrack;
  return rows.map((row, index) => {
    if (lineTracks[index] !== previousTrack) slots.fill(null);
    previousTrack = lineTracks[index];
    const ids = new Set(row.map(item => item.id));
    slots = slots.map(id => ids.has(id) ? id : null);
    row.forEach(item => {
      if (slots.includes(item.id)) return;
      const free = slots.indexOf(null);
      if (free !== -1) slots[free] = item.id;
    });
    return {
      slots: slots.map(id => row.find(item => item.id === id) || null),
      overflow: row.filter(item => !slots.includes(item.id))
    };
  });
}

function analyzeSETimeline(lines, lineTracks, lineKinds) {
  const effects = [];
  const byName = new Map();
  const state = new Map();
  const rows = [];
  const warnings = [];
  let track = null;
  const keyOf = text => text.normalize('NFKC').replace(/[\s\u200B]+/g, '');
  const finishTrack = () => {
    state.forEach(item => warnings.push(`行${item.start}：SE「${effects[item.id].name}」に「ここまで」がありません。`));
    state.clear();
  };
  lines.forEach((line, index) => {
    if (track !== lineTracks[index]) {
      finishTrack();
      track = lineTracks[index];
    }
    let event = null;
    const text = line.replace(/^[\s\u200B]+/, '').trimEnd();
    const marker = lineKinds[index] !== 'comment'
      ? text.match(/^◆SE\s*[：:](.*?)(ここから|ここまで|中断|再開)[\s　]*$/i) : null;
    if (marker) {
      const name = marker[1].trim();
      const action = marker[2];
      let key = keyOf(name);
      // 名前省略は、対象を一意に判断できる場合だけ許可する。
      if (!key && action !== 'ここから') {
        const candidates = [...state.entries()].filter(([, item]) => action === '再開' ? item.paused : action === '中断' ? !item.paused : true);
        if (candidates.length === 1) key = candidates[0][0];
      }
      const current = state.get(key);
      if (action === 'ここから') {
        if (!key || current) {
          warnings.push(`行${index + 1}：SE名が空、または同じSEがすでに開始されています。`);
        } else {
          if (!byName.has(key)) {
            byName.set(key, effects.length);
            effects.push({ id: effects.length, name, ranges: [] });
          }
          const id = byName.get(key);
          const range = { track, start: index + 1, end: null, pauses: [] };
          effects[id].ranges.push(range);
          state.set(key, { id, start: index + 1, paused: false, range });
          event = { id, action, playing: true };
        }
      } else if (!current) {
        warnings.push(`行${index + 1}：SE「${name || '名前省略'}」の対象を特定できません。`);
      } else if (action === '中断' && !current.paused) {
        current.paused = true;
        current.range.pauses.push({ start: index + 1, end: null });
        event = { id: current.id, action, playing: false };
      } else if (action === '再開' && current.paused) {
        current.paused = false;
        current.range.pauses[current.range.pauses.length - 1].end = index + 1;
        event = { id: current.id, action, playing: true };
      } else if (action === 'ここまで') {
        current.range.end = index + 1;
        if (current.paused) warnings.push(`行${index + 1}：SE「${effects[current.id].name}」が中断のまま終了しています。`);
        event = { id: current.id, action, playing: !current.paused };
        state.delete(key);
      } else {
        warnings.push(`行${index + 1}：SE「${name}」の中断・再開の順序が不正です。`);
      }
    }
    const row = [...state.values()].filter(item => !item.paused).map(item => ({ id: item.id, action: '', playing: true }));
    if (event) {
      const existing = row.findIndex(item => item.id === event.id);
      if (existing >= 0) row[existing] = event;
      else row.push(event);
    }
    rows.push(row);
  });
  finishTrack();
  const layout = allocateSEColumns(rows, lineTracks);
  let overflowing = false;
  layout.forEach((row, index) => {
    if (row.overflow.length && (!overflowing || lineTracks[index] !== lineTracks[index - 1])) {
      warnings.push(`行${index + 1}：SEの表示が4列を超えています。「＋${row.overflow.length}」から追加のSEを確認してください。`);
    }
    overflowing = row.overflow.length > 0;
  });
  return { effects, rows, warnings, layout };
}

function showSEDetails(effect) {
  const effects = Array.isArray(effect) ? effect : [effect];
  const dialog = document.createElement('dialog');
  dialog.className = 'se-details';
  const title = document.createElement('h3');
  title.textContent = effects.length === 1 ? `S${effects[0].id + 1}：${effects[0].name}` : `表示枠を超えたSE（${effects.length}件）`;
  const detail = document.createElement('p');
  detail.textContent = effects.map(item => `${effects.length > 1 ? `S${item.id + 1}：${item.name}\n` : ''}${item.ranges.map(range => `${range.track}｜${range.start}行〜${range.end ? `${range.end}行` : '終了未指定'}${range.pauses.map(pause => `\n中断：${pause.start}行／再開：${pause.end ? `${pause.end}行` : '未指定'}`).join('')}`).join('\n\n')}`).join('\n\n');
  const close = document.createElement('button');
  close.className = 'se-details-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'SE詳細を閉じる');
  close.onclick = () => dialog.close();
  const outside = event => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', event => { pressedOutside = event.target === dialog && outside(event); });
  dialog.addEventListener('click', event => {
    if (pressedOutside && event.target === dialog && outside(event)) dialog.close();
    pressedOutside = false;
  });
  dialog.append(title, detail, close);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.appendChild(dialog);
  dialog.showModal();
}

const POSITION_LANES = [
  { key: 'left', label: '左' },
  { key: 'front-left', label: '正面左寄り' },
  { key: 'front', label: '正面' },
  { key: 'front-right', label: '正面右寄り' },
  { key: 'right', label: '右' },
  { key: 'unknown', label: '背後・後方' }
];
const CHARACTER_COLORS = ['#E50000', '#0000FF', '#008000', '#8A2BE2', '#D2691E', '#FF1493', '#00CED1', '#FFD700', '#FF8C00', '#2F4F4F'];
const CHARACTER_SOFT_COLORS = ['#FFDADA', '#D1F5FF', '#D1FFD1', '#E6D1FF', '#F5E0D1', '#FFD6EC', '#D6F7F9', '#FFF5CC', '#FFE5CC', '#DDE5E5'];

function characterColor(name, characters) {
  return CHARACTER_COLORS[Math.max(0, characters.indexOf(name)) % CHARACTER_COLORS.length];
}

function characterSoftColor(name, characters) {
  return CHARACTER_SOFT_COLORS[Math.max(0, characters.indexOf(name)) % CHARACTER_SOFT_COLORS.length];
}

function positionVisual(position) {
  const normalized = String(position || '').normalize('NFKC');
  const value = normalized.replace(/\s/g, '');
  const standaloneNear = /(?:^|[\s\u200B・、,：:／/|｜()（）])近(?=$|[\s\u200B・、,：:／/|｜()（）])/.test(normalized);
  const standaloneFar = /(?:^|[\s\u200B・、,：:／/|｜()（）])遠(?=$|[\s\u200B・、,：:／/|｜()（）])/.test(normalized);
  let lane = value && value !== '位置未指定' ? 'front' : 'unknown';
  if (/背後|後方|後ろ/.test(value)) lane = 'unknown';
  else if (/正面左寄り|正面左|左寄り/.test(value)) lane = 'front-left';
  else if (/正面右寄り|正面右|右寄り/.test(value)) lane = 'front-right';
  else if (/正面/.test(value)) lane = 'front';
  else if (/左/.test(value)) lane = 'left';
  else if (/右/.test(value)) lane = 'right';

  const vertical = /(?:上|↑)/.test(value) ? '↑' : /(?:下|↓)/.test(value) ? '↓' : '';
  let distance = '通常';
  let strength = 55;
  if (/密着|至近/.test(value)) { distance = '密着'; strength = 100; }
  else if (/近く|近い|近距離|近め/.test(value) || standaloneNear) { distance = '近'; strength = 76; }
  else if (/遠く|遠い|遠距離|遠め/.test(value) || standaloneFar) { distance = '遠'; strength = 30; }
  const rearSide = /背後|後方|後ろ/.test(value) ? (/左/.test(value) ? 'left' : /右/.test(value) ? 'right' : 'center') : null;
  return { lane, vertical, distance, strength, rearSide };
}

function positionMapPoint(position) {
  const visual = positionVisual(position);
  if (!position || position === '位置未指定') return null;
  const angle = visual.rearSide
    ? ({ left: 135, right: 45, center: 90 }[visual.rearSide])
    : ({ front: -90, 'front-left': -135, 'front-right': -45, left: 180, right: 0 }[visual.lane] ?? 90);
  const radius = { '密着': 64, '近': 82, '通常': 101, '遠': 119 }[visual.distance];
  const radians = angle * Math.PI / 180;
  return { x: 150 + Math.cos(radians) * radius, y: 150 + Math.sin(radians) * radius, visual };
}

let positionMapLineIndex = -1;

function fitPositionMapToViewport() {
  const panel = document.getElementById('positionMapPanel');
  if (!panel || !panel.getClientRects().length) return;
  const viewport = window.visualViewport;
  const width = viewport?.width || document.documentElement.clientWidth;
  const height = viewport?.height || document.documentElement.clientHeight;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const gap = Math.min(12, width / 10, height / 10);
  panel.style.width = `${Math.min(290, width - gap * 2)}px`;
  panel.style.maxWidth = `${width - gap * 2}px`;
  panel.style.maxHeight = `${Math.max(40, height - gap * 2)}px`;
  const rect = panel.getBoundingClientRect();
  panel.style.right = 'auto';
  panel.style.bottom = 'auto';
  panel.style.left = `${Math.max(left + gap, left + width - rect.width - gap)}px`;
  panel.style.top = `${Math.max(top + gap, top + height - rect.height - gap)}px`;
}

window.addEventListener('resize', fitPositionMapToViewport);
window.visualViewport?.addEventListener('resize', fitPositionMapToViewport);
window.visualViewport?.addEventListener('scroll', fitPositionMapToViewport);

function rotateMapPoint(point, degrees) {
  const radians = degrees * Math.PI / 180;
  return { ...point, x: 150 + (point.x - 150) * Math.cos(radians) - (point.y - 150) * Math.sin(radians),
    y: 150 + (point.x - 150) * Math.sin(radians) + (point.y - 150) * Math.cos(radians) };
}


function getMapLastAppearances(analysis) {
  let last = new Map();
  return analysis.lineStatuses.map((statuses, index) => {
    if (analysis.lineKinds[index] === 'track') last = new Map();
    Object.entries(statuses).forEach(([name, status]) => {
      if (['main', 'material', 'simultaneous', 'bgv'].includes(status.mode)) last.set(name, index);
    });
    // 同一トラックの行から同じMapを参照し、最終出番を共有する。
    return last;
  });
}

function renderPositionMap(lineIndex) {
  positionMapLineIndex = lineIndex;
  const layer = document.getElementById('positionMapCharacters');
  const caption = document.getElementById('positionMapCaption');
  if (!layer || !caption) return;
  if (!currentAnalysis || lineIndex < 0) { layer.replaceChildren(); caption.textContent = ''; return; }
  const positions = currentAnalysis.positionHistory[lineIndex] || {};
  const statuses = currentAnalysis.continuousStatuses[lineIndex] || {};
  if (!currentAnalysis.mapLastAppearances) currentAnalysis.mapLastAppearances = getMapLastAppearances(currentAnalysis);
  const lastAppearances = currentAnalysis.mapLastAppearances[lineIndex];
  const mode = document.getElementById('positionMapMode');
  const anchor = document.getElementById('positionMapAnchor');
  if (anchor && anchor.dataset.names !== JSON.stringify(currentAnalysis.characters)) {
    const selected = anchor.value;
    anchor.replaceChildren();
    currentAnalysis.characters.forEach(name => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      anchor.appendChild(option);
    });
    if (currentAnalysis.characters.includes(selected)) anchor.value = selected;
    anchor.dataset.names = JSON.stringify(currentAnalysis.characters);
  }
  const rotateListener = mode?.value === 'listener';
  const control = document.getElementById('positionMapAnchorControl');
  if (control) control.hidden = !rotateListener;
  const anchorPosition = anchor ? statuses[anchor.value]?.position || positions[anchor.value] : null;
  const anchorPoint = positionMapPoint(anchorPosition);
  const rotation = rotateListener && anchorPoint ? -90 - Math.atan2(anchorPoint.y - 150, anchorPoint.x - 150) * 180 / Math.PI : 0;
  document.getElementById('mapHead')?.setAttribute('transform', `rotate(${rotation} 150 150)`);
  [['mapFrontLabel', 150, 14], ['mapRearLabel', 150, 290], ['mapLeftLabel', 12, 154], ['mapRightLabel', 288, 154]].forEach(([id, x, y]) => {
    const label = document.getElementById(id);
    const p = rotateMapPoint({ x, y }, rotation);
    if (label) { label.setAttribute('x', p.x); label.setAttribute('y', p.y); }
  });
  [mode, anchor].forEach(select => {
    if (select) select.onchange = () => renderPositionMap(positionMapLineIndex);
  });
  const placed = [];
  const unknown = [];
  const ns = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const old = new Map([...layer.children].map(node => [node.dataset.character, node]));
  currentAnalysis.characters.forEach(name => {
    const lastAppearance = lastAppearances?.get(name);
    if (lastAppearance !== undefined && lineIndex > lastAppearance) return;
    const position = statuses[name]?.position || positions[name];
    if (!position) return;
    const originalPoint = positionMapPoint(position);
    if (!originalPoint) { unknown.push(name); return; }
    const point = rotateMapPoint(originalPoint, rotation);
    let { x, y } = point;
    // キャラ順に配置し、同じ位置の顔が重なり切らないようにずらす。
    for (let attempt = 0; attempt < 30 && placed.some(p => Math.hypot(x - p.x, y - p.y) < 31); attempt++) {
      const angle = attempt * 2.4;
      const offset = 16 + Math.floor(attempt / 5) * 8;
      x = Math.max(28, Math.min(272, point.x + Math.cos(angle) * offset));
      y = Math.max(30, Math.min(269, point.y + Math.sin(angle) * offset));
    }
    placed.push({ x, y });
    const color = characterColor(name, currentAnalysis.characters);
    const mode = statuses[name]?.mode;
    const active = Boolean(mode && mode !== 'hold');
    let group = old.get(name);
    if (!group) { group = svg('g', {}); group.dataset.character = name; layer.appendChild(group); }
    old.delete(name);
    group.replaceChildren();
    group.appendChild(svg('title', {}, `${name}｜${position}${active ? '' : '（最終位置）'}`));
    group.appendChild(svg('line', { x1: x, y1: y, x2: point.x, y2: point.y, stroke: color, 'stroke-width': 1, opacity: .55 }));
    const face = svg('g', { class: `map-face${active ? '' : ' map-waiting'}`, transform: `translate(${x},${y})` });
    if (mode === 'bgv') face.appendChild(svg('circle', { r: 17, fill: 'none', stroke: color, 'stroke-dasharray': '3 3', 'stroke-width': 2 }));
    face.appendChild(svg('circle', { r: 13, fill: active ? color : '#fff', stroke: color, 'stroke-width': 2 }));
    const ink = active ? '#fff' : color;
    face.appendChild(svg('path', { d: 'M-5 -3 h1 M4 -3 h1 M-5 3 Q0 8 5 3', stroke: ink, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' }));
    face.appendChild(svg('text', { x: 18, y: 0, class: 'map-height', fill: color }, point.visual.vertical));
    face.appendChild(svg('text', { x: 0, y: 26, class: 'map-name', fill: color }, name));
    group.appendChild(face);
  });
  old.forEach(node => node.remove());
  caption.textContent = `${currentAnalysis.lineTracks[lineIndex]}・${lineIndex + 1}行目${rotateListener && !anchorPoint ? '｜基準キャラの位置待ち' : ''}${unknown.length ? `｜位置未指定：${unknown.join('、')}` : ''}`;
  const panel = document.getElementById('positionMapPanel');
  if (panel) panel.ontoggle = fitPositionMapToViewport;
  fitPositionMapToViewport();
}

function normalizeTrackName(line, order) {
  const normalized = line.normalize('NFKC').replace(/[＝=]+/g, '').trim();
  const prefix = normalized.match(/^(?:トラック|track|tr)\s*/i);
  const suffix = prefix ? normalized.slice(prefix[0].length).trim() : normalized;
  const bonus = suffix.match(/^(?:特典|bonus|ボーナス)(?:[\s：:_-]*([0-9]+))?/i);
  if (bonus) return `TR特典${bonus[1] ? String(Number(bonus[1])).padStart(2, '0') : ''}`;
  if (/^小説/i.test(suffix)) return 'TR小説';
  const number = suffix.match(/^(?:第\s*)?([0-9]+)/);
  return number ? `TR${String(Number(number[1])).padStart(2, '0')}` : `TR${String(order).padStart(2, '0')}`;
}

function isTrackLine(line) {
  return /^(?:トラック|track|tr|特典|bonus|ボーナス|小説)/i.test(line.normalize('NFKC').trim());
}

function loopMarker(line) {
  const match = line.match(/^[（(]([^｜|]+)[｜|]ループ[：:](.*?)(ここから|ここまで|中断|再開)[\s　]*[）)]$/);
  return match ? { character: match[1].trim(), label: match[2].trim(), type: match[3] } : null;
}

function materialCode(value) {
  const normalized = String(value || '').normalize('NFKC').trim().replace(/^[＊*]\s*/, '');
  return normalized.match(/^([A-Z]+[0-9]+)/i)?.[1].toUpperCase() || '';
}

function isDialogueLine(line) {
  const value = line.trim();
  if (!value) return false;
  if (/^(?:\/\/|◇音声[：:]|□演技[：:]|◆SE[：:]|■|※|＊|《|%%%|【同時|[（(].*[｜|]ループ|[＝=]{3,})/.test(value)) return false;
  if (isTrackLine(value)) return false;
  return true;
}

function findSpeakerBlockPosition(lines, speakerLineIndex) {
  for (let index = speakerLineIndex + 1; index < lines.length; index += 1) {
    const value = lines[index].trim();
    if (/^\/\/[^：:\t\n]+[：:]/.test(value) || isTrackLine(value)) break;
    const match = value.match(/^◇音声[：:](.*)$/);
    if (match) return match[1].trim();
  }
  return '';
}

function samePosition(left, right) {
  const normalize = value => String(value || '').normalize('NFKC').replace(/[\s、,]/g, '');
  return normalize(left) === normalize(right);
}

function analyzeScript(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const characters = [];
  const tracks = [];
  const events = [];
  const lineStatuses = lines.map(() => ({}));
  const lineTracks = [];
  const lineKinds = lines.map(() => 'other');
  const lineSpeakers = lines.map(() => '');
  const positionChanges = lines.map(() => ({}));
  const warnings = [];
  const positions = {};
  const activeLoops = new Map();
  const pausedLoops = new Map();
  const materialDefinitions = new Map();
  let track = 'TR未特定';
  let trackOrder = 0;
  let speaker = '';
  let inComment = false;
  let simultaneous = null;
  let lastEvent = null;

  const rememberCharacter = name => {
    if (name && !characters.includes(name)) characters.push(name);
  };
  const rememberTrack = name => {
    if (!tracks.includes(name)) tracks.push(name);
  };
  const resetAggregation = () => { lastEvent = null; };

  const makeStatuses = (mainSpeaker, mode, mainLines = 1) => {
    const statuses = {};
    if (mainSpeaker) {
      statuses[mainSpeaker] = { mode, position: positions[mainSpeaker] || '位置未指定', lines: mainLines, label: '' };
    }
    activeLoops.forEach((loop, name) => {
      statuses[name] = { mode: 'bgv', position: positions[name] || loop.position || '位置未指定', lines: 1, label: loop.label || 'ループ' };
    });
    return statuses;
  };

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) lineKinds[index] = 'blank';
    lineTracks[index] = track;
    activeLoops.forEach((loop, name) => {
      lineStatuses[index][name] = {
        mode: 'bgv', position: loop.position || positions[name] || '位置未指定', label: loop.label || 'ループ'
      };
    });
    if (trimmed.includes('%%%')) {
      lineKinds[index] = 'comment';
      const markers = (trimmed.match(/%%%/g) || []).length;
      if (markers % 2 === 1) inComment = !inComment;
      resetAggregation();
      return;
    }
    if (inComment) {
      lineKinds[index] = 'comment';
      return;
    }

    if (isTrackLine(trimmed)) {
      lineKinds[index] = 'track';
      if (simultaneous) {
        warnings.push(`行${lineNumber}：同時区間が閉じる前に新しいトラックが始まりました。`);
        simultaneous = null;
      }
      activeLoops.forEach((loop, name) => {
        warnings.push(`行${lineNumber}：${name}のループ「${loop.label}」が閉じる前に新しいトラックが始まりました。`);
      });
      activeLoops.clear();
      pausedLoops.forEach((loop, name) => warnings.push(`行${loop.pausedAt}：${name}のループが再開されないままトラックが変わりました。`));
      pausedLoops.clear();
      Object.keys(positions).forEach(name => delete positions[name]);
      lineStatuses[index] = {};
      trackOrder += 1;
      track = normalizeTrackName(trimmed, trackOrder);
      lineTracks[index] = track;
      // 見出し直前の空行と上側の区切り線も、新しいトラックに含める。
      let borderIndex = index - 1;
      while (borderIndex >= 0 && !lines[borderIndex].trim()) borderIndex -= 1;
      if (borderIndex >= 0 && /^[＝=]{3,}$/.test(lines[borderIndex].trim())) {
        lineKinds[borderIndex] = 'track';
        for (let rowIndex = borderIndex; rowIndex < index; rowIndex += 1) {
          lineTracks[rowIndex] = track;
          lineStatuses[rowIndex] = {};
          lineSpeakers[rowIndex] = '';
        }
      }
      rememberTrack(track);
      speaker = '';
      resetAggregation();
      return;
    }

    const speakerMatch = trimmed.match(/^\/\/([^：:\t\n]+)[：:]/);
    if (speakerMatch) {
      lineKinds[index] = 'speaker';
      speaker = speakerMatch[1].trim();
      lineSpeakers[index] = speaker;
      rememberCharacter(speaker);
      const blockPosition = findSpeakerBlockPosition(lines, index);
      const previousPosition = positions[speaker];
      if (blockPosition && previousPosition && !samePosition(previousPosition, blockPosition)) {
        positionChanges[index][speaker] = { from: previousPosition, to: blockPosition };
      }
      if (blockPosition) positions[speaker] = blockPosition;
      if (lineStatuses[index][speaker]) {
        lineStatuses[index][speaker].position = positions[speaker] || lineStatuses[index][speaker].position;
      } else {
        lineStatuses[index][speaker] = {
          mode: 'hold', position: positions[speaker] || '位置未指定', label: ''
        };
      }
      if (simultaneous) simultaneous.seenCharacters.add(speaker);
      resetAggregation();
      return;
    }

    const positionMatch = trimmed.match(/^◇音声[：:](.*)$/);
    if (positionMatch && speaker) {
      lineKinds[index] = 'position';
      const nextPosition = positionMatch[1].trim() || '位置未指定';
      const previousPosition = positions[speaker];
      if (previousPosition && !samePosition(previousPosition, nextPosition)) {
        positionChanges[index][speaker] = { from: previousPosition, to: nextPosition };
      }
      positions[speaker] = nextPosition;
      if (!lineStatuses[index][speaker]) {
        lineStatuses[index][speaker] = { mode: 'position', position: positions[speaker], label: '' };
      }
      if (simultaneous) simultaneous.positions[speaker] = positions[speaker];
      resetAggregation();
      return;
    }

    if (/^【同時.*ここから/.test(trimmed)) {
      lineKinds[index] = 'simultaneous-start';
      if (simultaneous) warnings.push(`行${lineNumber}：同時区間が閉じる前に次の同時区間が始まりました。`);
      simultaneous = {
        start: lineNumber,
        track,
        seenCharacters: new Set(),
        dialogueCounts: {},
        loopCharacters: new Map(),
        interruptedLoops: new Set(),
        positions: { ...positions }
      };
      resetAggregation();
      return;
    }

    const loop = loopMarker(trimmed);
    if (loop) {
      lineKinds[index] = ['ここから', '再開'].includes(loop.type) ? 'loop-start' : 'loop-end';
      rememberCharacter(loop.character);
      if (loop.type === 'ここから') {
        if (pausedLoops.has(loop.character)) {
          warnings.push(`行${lineNumber}：${loop.character}の中断中のループを先に再開してください。`);
          return;
        }
        const code = materialCode(loop.label);
        const definition = code ? materialDefinitions.get(`${loop.character}|${code}`) : null;
        const loopPosition = definition?.position || positions[loop.character] || '位置未指定';
        if (code && !definition) warnings.push(`行${lineNumber}：${loop.character}の素材「${code}」の定義が見つかりません。現在位置を使用します。`);
        activeLoops.set(loop.character, { label: loop.label, line: lineNumber, position: loopPosition, code });
        lineStatuses[index][loop.character] = {
          mode: 'bgv', position: loopPosition, label: loop.label || 'ループ'
        };
        if (simultaneous) simultaneous.loopCharacters.set(loop.character, { label: loop.label, position: loopPosition });
      } else if (loop.type === '中断') {
        const playing = activeLoops.get(loop.character);
        if (!playing) {
          warnings.push(`行${lineNumber}：${loop.character}に中断できるループがありません。`);
        } else {
          pausedLoops.set(loop.character, { ...playing, pausedAt: lineNumber });
          activeLoops.delete(loop.character);
          delete lineStatuses[index][loop.character];
          simultaneous?.interruptedLoops.add(loop.character);
        }
      } else if (loop.type === '再開') {
        const paused = pausedLoops.get(loop.character);
        if (!paused) {
          warnings.push(`行${lineNumber}：${loop.character}に中断中のループがありません。`);
        } else {
          pausedLoops.delete(loop.character);
          activeLoops.set(loop.character, paused);
          lineStatuses[index][loop.character] = { mode: 'bgv', position: paused.position, label: paused.label || 'ループ' };
          simultaneous?.interruptedLoops.add(loop.character);
        }
      } else if (pausedLoops.has(loop.character)) {
        warnings.push(`行${lineNumber}：${loop.character}のループが再開されないまま終了しました。`);
        pausedLoops.delete(loop.character);
      } else if (!activeLoops.has(loop.character)) {
        warnings.push(`行${lineNumber}：${loop.character}のループ開始が見つかりません。`);
      } else {
        activeLoops.delete(loop.character);
      }
      resetAggregation();
      return;
    }

    if (/^【同時.*ここまで/.test(trimmed)) {
      lineKinds[index] = 'simultaneous-end';
      if (!simultaneous) {
        warnings.push(`行${lineNumber}：同時区間の開始が見つかりません。`);
        return;
      }
      const statuses = {};
      simultaneous.seenCharacters.forEach(name => {
        const loopData = simultaneous.loopCharacters.get(name);
        statuses[name] = {
          mode: simultaneous.loopCharacters.has(name) ? 'bgv' : 'simultaneous',
          position: loopData?.position || positions[name] || simultaneous.positions[name] || '位置未指定',
          lines: simultaneous.dialogueCounts[name] || 1,
          label: loopData?.label || ''
        };
      });
      simultaneous.loopCharacters.forEach((loopData, name) => {
        statuses[name] = { mode: 'bgv', position: loopData.position || positions[name] || '位置未指定', lines: 1, label: loopData.label };
      });

      // 同時区間では、区間内に登場する全キャラクターが全行で再生中。
      // ループ/BGVが明示されている行だけはBGV表示を優先する。
      const currentPositions = {};
      Object.entries(statuses).forEach(([name, status]) => {
        // 出番より前の行には、そのキャラの区間内の最初の位置を補う。
        let firstPosition = '';
        for (let rowIndex = simultaneous.start - 1; rowIndex < lineNumber; rowIndex++) {
          const existing = lineStatuses[rowIndex][name];
          if (existing?.position && existing.position !== '位置未指定') {
            firstPosition = existing.position;
            break;
          }
        }
        currentPositions[name] = firstPosition || simultaneous.positions[name] || status.position || '位置未指定';
      });
      for (let rowIndex = simultaneous.start - 1; rowIndex < lineNumber; rowIndex += 1) {
        Object.entries(statuses).forEach(([name, status]) => {
          const existing = lineStatuses[rowIndex][name];
          // 行順で更新し、以後の空白行・ト書きにもその時点の位置を引き継ぐ。
          if (existing?.position) currentPositions[name] = existing.position;
          if (existing?.mode === 'bgv') return;
          if (status.mode === 'bgv' && simultaneous.interruptedLoops.has(name)) {
            if (!simultaneous.seenCharacters.has(name)) return;
            status = { ...status, mode: 'simultaneous', label: '' };
          }
          lineStatuses[rowIndex][name] = {
            mode: 'simultaneous',
            position: currentPositions[name],
            label: ''
          };
        });
      }
      events.push({ track: simultaneous.track, start: simultaneous.start, end: lineNumber, statuses });
      simultaneous = null;
      resetAggregation();
      return;
    }

    const normalizedLine = trimmed.normalize('NFKC');
    if (/^[＊*]/.test(normalizedLine) && /\d+(?:\.\d+)?\s*(?:秒|回)/.test(normalizedLine) && speaker) {
      lineKinds[index] = 'material';
      const code = materialCode(normalizedLine);
      if (code) {
        materialDefinitions.set(`${speaker}|${code}`, {
          character: speaker,
          code,
          position: positions[speaker] || '位置未指定',
          line: lineNumber
        });
      }
      if (!lineStatuses[index][speaker]) {
        lineStatuses[index][speaker] = { mode: 'material', position: positions[speaker] || '位置未指定', label: '' };
      }
      resetAggregation();
      return;
    }

    if (!isDialogueLine(rawLine) || !speaker) return;
    lineKinds[index] = 'dialogue';
    rememberTrack(track);
    if (simultaneous) {
      simultaneous.seenCharacters.add(speaker);
      simultaneous.dialogueCounts[speaker] = (simultaneous.dialogueCounts[speaker] || 0) + 1;
      if (!lineStatuses[index][speaker]) {
        lineStatuses[index][speaker] = { mode: 'simultaneous', position: positions[speaker] || '位置未指定', label: '' };
      }
      return;
    }

    if (!lineStatuses[index][speaker]) {
      lineStatuses[index][speaker] = { mode: 'main', position: positions[speaker] || '位置未指定', label: '' };
    }

    const loopSignature = [...activeLoops.entries()].map(([name, data]) => `${name}:${data.label}`).join('|');
    const signature = `${track}|${speaker}|${positions[speaker] || ''}|${loopSignature}`;
    if (lastEvent && lastEvent.signature === signature) {
      lastEvent.end = lineNumber;
      lastEvent.statuses[speaker].lines += 1;
    } else {
      const event = { track, start: lineNumber, end: lineNumber, statuses: makeStatuses(speaker, 'main'), signature };
      events.push(event);
      lastEvent = event;
    }
  });

  if (simultaneous) warnings.push(`行${simultaneous.start}：同時区間が閉じられていません。`);
  activeLoops.forEach((loop, name) => warnings.push(`行${loop.line}：${name}のループ「${loop.label}」が閉じられていません。`));
  pausedLoops.forEach((loop, name) => warnings.push(`行${loop.pausedAt}：${name}のループが再開されていません。`));
  if (!characters.length) warnings.push('「//キャラ名：」形式の話者指定が見つかりませんでした。');
  if (!tracks.length) tracks.push('TR未特定');

  const continuousStatuses = [];
  const positionHistory = [];
  const latestPositions = {};
  let foregroundSpeaker = '';
  lineStatuses.forEach((statuses, index) => {
    if (lineKinds[index] === 'track') {
      foregroundSpeaker = '';
      Object.keys(latestPositions).forEach(name => delete latestPositions[name]);
    }
    if (lineSpeakers[index]) foregroundSpeaker = lineSpeakers[index];
    Object.entries(statuses).forEach(([name, status]) => {
      latestPositions[name] = status.position || latestPositions[name] || '位置未指定';
    });
    const row = Object.fromEntries(Object.entries(statuses).map(([name, status]) => [name, { ...status }]));
    if (foregroundSpeaker && !row[foregroundSpeaker]) {
      row[foregroundSpeaker] = {
        mode: 'hold', position: latestPositions[foregroundSpeaker] || '位置未指定', label: ''
      };
    }
    continuousStatuses.push(row);
    positionHistory.push({ ...latestPositions });
  });

  const se = analyzeSETimeline(lines, lineTracks, lineKinds);
  warnings.push(...se.warnings);
  return { lines, characters, tracks, events, warnings, lineStatuses, continuousStatuses, positionHistory, lineTracks, lineKinds, lineSpeakers, positionChanges, materialDefinitions, se };
}

function aggregate(analysis) {
  const totals = {};
  const byTrack = {};
  analysis.characters.forEach(name => {
    totals[name] = { main: 0, simultaneous: 0, bgv: 0 };
  });
  analysis.tracks.forEach(track => {
    byTrack[track] = {};
    analysis.characters.forEach(name => { byTrack[track][name] = { main: 0, simultaneous: 0, bgv: 0 }; });
  });
  analysis.events.forEach(event => {
    Object.entries(event.statuses).forEach(([name, status]) => {
      const value = Math.max(1, status.lines || 1);
      if (!totals[name]) totals[name] = { main: 0, simultaneous: 0, bgv: 0 };
      if (!byTrack[event.track]) byTrack[event.track] = {};
      if (!byTrack[event.track][name]) byTrack[event.track][name] = { main: 0, simultaneous: 0, bgv: 0 };
      totals[name][status.mode] += value;
      byTrack[event.track][name][status.mode] += value;
    });
  });
  return { totals, byTrack };
}

function statMarkup(stats) {
  const parts = [];
  if (stats.main) parts.push(`<span class="mini-stat main">通常 ${stats.main}</span>`);
  if (stats.simultaneous) parts.push(`<span class="mini-stat simultaneous">同時 ${stats.simultaneous}</span>`);
  if (stats.bgv) parts.push(`<span class="mini-stat bgv">BGV ${stats.bgv}</span>`);
  return parts.length ? `<div class="overview-stat">${parts.join('')}</div>` : '<div class="empty-cell">—</div>';
}

function renderSummary(analysis, totals) {
  elements.summary.innerHTML = analysis.characters.map(name => {
    const stats = totals[name];
    return `<article class="summary-card" style="border-left:4px solid ${characterColor(name, analysis.characters)}"><strong>${escapeHtml(name)}</strong><div class="summary-counts">${statMarkup(stats)}</div></article>`;
  }).join('');
  elements.characterLegend.innerHTML = analysis.characters.map(name => `<span><i style="background:${characterColor(name, analysis.characters)}"></i>${escapeHtml(name)}</span>`).join('');
}

function renderOverview(analysis) {
  const counts = {};
  analysis.tracks.forEach(track => {
    counts[track] = {};
    analysis.characters.forEach(name => { counts[track][name] = { left: 0, right: 0 }; });
  });
  let speaker = '';
  analysis.lines.forEach((line, index) => {
    if (analysis.lineKinds[index] === 'track') speaker = '';
    if (analysis.lineSpeakers[index]) speaker = analysis.lineSpeakers[index];
    if (analysis.lineKinds[index] !== 'position' || !speaker) return;
    const track = analysis.lineTracks[index];
    const instruction = line.trim().match(/^◇音声[：:](.*)$/)?.[1] || '';
    if (!counts[track]?.[speaker]) return;
    if (/左/.test(instruction)) counts[track][speaker].left += 1;
    if (/右/.test(instruction)) counts[track][speaker].right += 1;
  });

  const head = analysis.characters.map(name => `<th>${escapeHtml(name)}</th>`).join('');
  const rows = analysis.tracks.map(track => {
    const cells = analysis.characters.map(name => {
      const value = counts[track][name];
      const leftClass = value.left > 0 ? 'left nonzero' : 'zero';
      const rightClass = value.right > 0 ? 'right nonzero' : 'zero';
      return `<td><div class="direction-count" style="--character-color:${characterColor(name, analysis.characters)}"><span class="${leftClass}">左 <strong>${value.left}</strong></span><span class="${rightClass}">右 <strong>${value.right}</strong></span></div></td>`;
    }).join('');
    return `<tr><td><strong>${escapeHtml(track)}</strong></td>${cells}</tr>`;
  }).join('');
  elements.overview.innerHTML = `<table class="overview-table position-count-table"><thead><tr><th>トラック</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function renderTrackOptions(analysis) {
  elements.trackSelect.innerHTML = `<option value="all">全トラック</option>${analysis.tracks.map(track => `<option value="${escapeHtml(track)}">${escapeHtml(track)}</option>`).join('')}`;
}

function buildSourcePresentations(analysis) {
  let speaker = '';
  return analysis.lines.map((line, index) => {
    const trimmed = line.trim();
    if (analysis.lineKinds[index] === 'track') speaker = '';
    if (analysis.lineSpeakers[index]) speaker = analysis.lineSpeakers[index];

    if (!trimmed) return { className: '', style: '' };
    if (analysis.lineKinds[index] === 'comment') return { className: 'source-comment', style: '' };
    if (/^[＝=]{3,}/.test(trimmed) || analysis.lineKinds[index] === 'track') return { className: 'source-track', style: '' };
    if (/^◆SE[：:]/.test(trimmed) || /^■編集[：:]/.test(trimmed)) return { className: 'source-common-gray', style: '' };
    if (/^【同時.*(?:ここから|ここまで)/.test(trimmed)) return { className: 'source-simultaneous', style: '' };
    if (/^(?:◆SE方向[：:]|※補足[：:]|《状況[：:])/.test(trimmed)) return { className: '', style: '' };

    const loop = loopMarker(trimmed);
    if (loop && analysis.characters.includes(loop.character)) {
      return {
        className: 'source-character source-loop',
        style: `--source-character:${characterColor(loop.character, analysis.characters)};--source-soft:${characterSoftColor(loop.character, analysis.characters)}`
      };
    }
    if (/^[（(][^）)]*[）)]$/.test(trimmed)) return { className: '', style: '' };

    if (speaker && analysis.characters.includes(speaker)) {
      const isBold = /^(?:\/\/|◇音声[：:]|□演技[：:]|[＊*])/.test(trimmed);
      const isMaterial = /^[＊*]/.test(trimmed.normalize('NFKC'));
      return {
        className: `source-character${isBold ? ' source-bold' : ''}${isMaterial ? ' source-material' : ''}`,
        style: `--source-character:${characterColor(speaker, analysis.characters)};--source-soft:${characterSoftColor(speaker, analysis.characters)}`
      };
    }
    return { className: '', style: '' };
  });
}

function renderTimeline(track, preserveScroll = false) {
  const scrollTop = preserveScroll ? elements.timeline.scrollTop : 0;
  const scrollLeft = preserveScroll ? elements.timeline.scrollLeft : 0;
  const analysis = currentAnalysis;
  const sourcePresentations = buildSourcePresentations(analysis);
  const indexes = analysis.lines.map((_, index) => index).filter(index => track === 'all' || analysis.lineTracks[index] === track);
  let seColumnCount = 1;
  indexes.forEach(index => analysis.se.layout[index].slots.forEach((item, slot) => {
    if (item) seColumnCount = Math.max(seColumnCount, slot + 1);
  }));
  const seWidth = Math.max(80, seColumnCount * 46 + 10);
  const columns = `52px minmax(300px, 2.6fr) repeat(${POSITION_LANES.length}, minmax(54px, .34fr)) ${seWidth}px`;
  const positionHead = POSITION_LANES.map(position => `<div class="continuous-head character-head">${position.label}</div>`).join('');
  const rows = indexes.map(index => {
    const statuses = analysis.continuousStatuses[index];
    const cells = POSITION_LANES.map(position => {
      const occupants = Object.entries(statuses)
        .filter(([, status]) => positionVisual(status.position).lane === position.key)
        .map(([name, status]) => ({ name, status }));
      occupants.sort((left, right) => {
        return analysis.characters.indexOf(left.name) - analysis.characters.indexOf(right.name);
      });
      const markers = occupants.map(({ name, status }) => {
        const visual = positionVisual(status.position);
        const crowded = occupants.length >= 4;
        const shortDistance = occupants.length >= 3
          ? ({ '密着': '密', '近': '近', '通常': '中', '遠': '遠' }[visual.distance] || visual.distance)
          : visual.distance;
        const details = [visual.vertical, shortDistance].filter(Boolean).join(' ');
        const change = analysis.positionChanges[index][name];
        const changeTitle = change ? `｜${change.from} → ${change.to}` : '';
        const verticalChanged = change && positionVisual(change.from).vertical !== visual.vertical;
        const verticalMarker = !crowded && visual.vertical ? `<b class="${verticalChanged ? 'changed-value' : ''}">${visual.vertical}</b>` : '';
        const distanceMarker = crowded ? '' : `<small>${escapeHtml(details.replace(visual.vertical, '').trim())}</small>`;
        const title = `${name}｜${status.position}${changeTitle}`;
        return `<span class="position-marker ${status.mode}${crowded ? ' compact-band' : ''}" style="--character-color:${characterColor(name, analysis.characters)};--distance-strength:${visual.strength}%" title="${escapeHtml(title)}">${verticalMarker}${distanceMarker}</span>`;
      }).join('');
      return `<div class="continuous-cell position-cell count-${occupants.length}">${markers}</div>`;
    }).join('');
    const source = sourcePresentations[index];
    const seLayout = analysis.se.layout[index];
    const seContent = seLayout.slots.slice(0, seColumnCount).map(item => {
      const id = item?.id;
      const glyph = item ? ({ 'ここから': '▶', 'ここまで': '■', '中断': 'Ⅱ', '再開': '▶' }[item.action] || '') : '';
      return item ? `<button type="button" class="se-band${item.playing ? '' : ' se-paused'}" data-se-id="${id}" style="--se-hue:${(id * 47 + 165) % 360}" title="${escapeHtml(`S${id + 1}：${analysis.se.effects[id].name}${item.action ? `（${item.action}）` : ''}`)}">S${id + 1}${glyph}</button>` : '<span></span>';
    }).join('');
    const overflow = seLayout.overflow.length ? `<button type="button" class="se-overflow" data-se-overflow="${index}" title="追加のSEを確認">＋${seLayout.overflow.length}</button>` : '';
    return `<div class="continuous-row" data-line-index="${index}" style="grid-template-columns:${columns}"><div class="source-number">${index + 1}</div><div class="source-text ${source.className}" style="${source.style}">${escapeHtml(analysis.lines[index]) || '&nbsp;'}</div>${cells}<div class="continuous-cell se-cell se-expanded" style="grid-template-columns:repeat(${seColumnCount}, minmax(0, 1fr))">${seContent}${overflow}</div></div>`;
  }).join('');
  elements.timeline.innerHTML = `<div class="continuous-header" style="grid-template-columns:${columns}"><div class="continuous-head">行</div><div class="continuous-head script-head">台本<span class="current-track" aria-label="現在表示中のトラック"></span></div>${positionHead}<div class="continuous-head se-head">SE</div></div>${rows}`;
  elements.timeline.querySelectorAll('[data-se-id]').forEach(button => {
    button.onclick = () => showSEDetails(analysis.se.effects[Number(button.dataset.seId)]);
  });
  elements.timeline.querySelectorAll('[data-se-overflow]').forEach(button => {
    button.onclick = () => showSEDetails(analysis.se.layout[Number(button.dataset.seOverflow)].overflow.map(item => analysis.se.effects[item.id]));
  });

  const timelineRows = Array.from(elements.timeline.querySelectorAll('.continuous-row'));
  let selectedRow = null;
  const clearSelection = () => {
    if (selectedRow) selectedRow.classList.remove('map-selected-row');
    selectedRow = null;
  };
  const selectSourceRow = source => {
    const row = source.closest('.continuous-row');
    if (!row) return;
    clearSelection();
    selectedRow = row;
    row.classList.add('map-selected-row');
    renderPositionTracker(Number(row.dataset.lineIndex));
  };
  timelineRows.forEach(row => {
    const source = row.querySelector('.source-text');
    source.tabIndex = 0;
    source.setAttribute('role', 'button');
    source.setAttribute('aria-label', `${Number(row.dataset.lineIndex) + 1}行目の立ち位置を表示`);
  });
  elements.timeline.onclick = event => {
    const source = event.target.closest('.source-text, .source-number');
    if (source && elements.timeline.contains(source)) selectSourceRow(source);
  };
  elements.timeline.onkeydown = event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.source-text')) {
      event.preventDefault();
      selectSourceRow(event.target);
    }
  };
  const timelineHeader = elements.timeline.querySelector('.continuous-header');
  const updateTrackerFromScroll = () => {
    if (!timelineRows.length) {
      renderPositionTracker(-1);
      return;
    }
    // offsetTopはスクロール枠ではなく別の祖先基準になる場合がある。
    // ヘッダーと行を同じ画面座標で比較し、直下に見えている行を選ぶ。
    const visibleTop = timelineHeader.getBoundingClientRect().bottom;
    let low = 0;
    let high = timelineRows.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const row = timelineRows[middle];
      if (row.getBoundingClientRect().bottom <= visibleTop) low = middle + 1;
      else high = middle;
    }
    renderPositionTracker(Number(timelineRows[low].dataset.lineIndex));
  };
  let scrollFrame = 0;
  elements.timeline.onscroll = () => {
    clearSelection();
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      updateTrackerFromScroll();
    });
  };
  elements.timeline.scrollTop = scrollTop;
  elements.timeline.scrollLeft = scrollLeft;
  updateTrackerFromScroll();
}

function renderPositionTracker(lineIndex) {
  renderPositionMap(lineIndex);
  const currentTrack = elements.timeline.querySelector('.current-track');
  if (currentTrack) {
    currentTrack.textContent = currentAnalysis && lineIndex >= 0
      ? `表示位置：${currentAnalysis.lineTracks[lineIndex] || 'TR未特定'}`
      : '';
  }
  if (!currentAnalysis || lineIndex < 0) {
    elements.positionTracker.hidden = true;
    return;
  }
  const positions = currentAnalysis.positionHistory[lineIndex] || {};
  const items = currentAnalysis.characters.filter(name => positions[name]).map(name => {
    return `<span class="tracker-item" title="${escapeHtml(`${name}の最終位置`)}"><i style="background:${characterColor(name, currentAnalysis.characters)}"></i><strong>${escapeHtml(name)}：</strong><span>${escapeHtml(positions[name])}</span></span>`;
  }).join('');
  elements.positionTracker.hidden = !items;
  elements.positionTracker.innerHTML = items
    ? `<span class="tracker-title">各キャラクターの最終位置（${lineIndex + 1}行まで）</span><div class="tracker-items">${items}</div>`
    : '';
}

function renderWarnings(warnings) {
  elements.warnings.hidden = warnings.length === 0;
  elements.warningList.innerHTML = warnings.map(warning => `<li>${escapeHtml(warning)}</li>`).join('');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function runAnalysis() {
  const text = elements.input.value;
  if (!text.trim()) {
    elements.input.focus();
    return;
  }
  currentAnalysis = analyzeScript(text);
  const stats = aggregate(currentAnalysis);
  renderSummary(currentAnalysis, stats.totals);
  renderOverview(currentAnalysis);
  renderTrackOptions(currentAnalysis);
  renderWarnings(currentAnalysis.warnings);
  elements.results.hidden = false;
  renderTimeline('all');
  elements.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

elements.analyze.addEventListener('click', runAnalysis);
elements.sample.addEventListener('click', () => {
  elements.input.value = SAMPLE_SCRIPT;
  runAnalysis();
});
elements.clear.addEventListener('click', () => {
  elements.input.value = '';
  elements.results.hidden = true;
  currentAnalysis = null;
  elements.input.focus();
});
elements.trackSelect.addEventListener('change', event => renderTimeline(event.target.value));
