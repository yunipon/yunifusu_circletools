// Wordの本文だけを読み取る。埋め込みオブジェクトや外部参照は開かない。
(function (F) {
  'use strict';
  const fail = message => { throw new Error(message); };
  const invalid = () => fail('Wordファイルを読み取れません。パスワード保護やファイル形式を確認してください。');
  const view = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (data, offset) => data.getUint16(offset, true);
  const u32 = (data, offset) => data.getUint32(offset, true);
  const decode = (bytes, encoding) => new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes);
  const maxBytes = F.MAX_FILE_BYTES;

  // DOCXのZIP内から本文XMLだけを取り出す。展開中もサイズを制限する。
  async function documentXml(bytes) {
    const zip = view(bytes);
    let end = bytes.length - 22;
    while (end >= Math.max(0, bytes.length - 65557)) {
      if (u32(zip, end) === 0x06054b50 && end + 22 + u16(zip, end + 20) === bytes.length) break;
      end--;
    }
    if (end < 0 || u32(zip, end) !== 0x06054b50) invalid();
    const entries = u16(zip, end + 10);
    let pos = u32(zip, end + 16);
    for (let i = 0; i < entries; i++) {
      if (u32(zip, pos) !== 0x02014b50) invalid();
      const nameLength = u16(zip, pos + 28);
      const name = bytes.subarray(pos + 46, pos + 46 + nameLength);
      if (new TextDecoder().decode(name) === 'word/document.xml') {
        const method = u16(zip, pos + 10);
        const size = u32(zip, pos + 24);
        const local = u32(zip, pos + 42);
        if (u16(zip, pos + 8) & 1 || u32(zip, local) !== 0x04034b50 || ![0, 8].includes(method)) invalid();
        if (size > maxBytes) fail('展開後のWord本文が20MBを超えています。');
        const start = local + 30 + u16(zip, local + 26) + u16(zip, local + 28);
        const data = bytes.subarray(start, start + u32(zip, pos + 20));
        let xml = data;
        if (method === 8) {
          const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          const reader = stream.getReader();
          xml = new Uint8Array(size);
          let offset = 0;
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (offset + value.length > size) { await reader.cancel(); invalid(); }
            xml.set(value, offset);
            offset += value.length;
          }
          if (offset !== size) invalid();
        }
        if (xml.length !== size) invalid();
        // ZIPエントリーのCRCを照合し、破損した本文の保存を防ぐ。
        let crc = -1;
        for (const byte of xml) {
          crc ^= byte;
          for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
        }
        if ((~crc >>> 0) !== u32(zip, pos + 16)) invalid();
        const encoding = xml[0] === 255 ? 'utf-16le' : xml[0] === 254 ? 'utf-16be' : 'utf-8';
        return new TextDecoder(encoding, { fatal: true }).decode(xml);
      }
      pos += 46 + nameLength + u16(zip, pos + 30) + u16(zip, pos + 32);
    }
    invalid();
  }

  function docxText(xml) {
    if (/<!DOCTYPE/i.test(xml)) invalid();
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const ns = doc.documentElement.namespaceURI;
    if (!['http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      'http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(ns)) invalid();
    const body = doc.getElementsByTagNameNS(ns, 'body')[0];
    if (!body || doc.querySelector('parsererror')) invalid();
    function read(node) {
      if (node.namespaceURI === ns) {
        switch (node.localName) {
          case 't': return node.textContent;
          case 'tab': case 'ptab': return '\t';
          case 'br': case 'cr': return '\n';
          case 'noBreakHyphen': return '\u2011';
          case 'softHyphen': return '\u00ad';
          case 'del': case 'moveFrom': case 'rt': case 'instrText':
          case 'pPr': case 'rPr': case 'sectPr': return '';
          case 'altChunk': case 'sym': case 'txbxContent':
            fail('本文にテキストボックスなど未対応の要素があります。WordからTXTに保存して取り込んでください。');
          case 'tc': return children(node).replace(/\n$/, '') + '\t';
          case 'tr': return children(node).replace(/\t$/, '') + '\n';
          case 'p': return children(node) + '\n';
        }
      }
      if (node.localName === 'AlternateContent') {
        return node.firstElementChild ? read(node.firstElementChild) : '';
      }
      return children(node);
    }
    function children(node) {
      let text = '';
      for (const child of node.children) text += read(child);
      return text;
    }
    // 段落間だけに改行を入れ、末尾の空段落や手動改行は保持する。
    return children(body).replace(/\n$/, '');
  }

  // Word 97〜2003の複合ファイル（MS-CFB）。通常のストリームと小容量用のミニストリーム。
  function compoundFile(bytes) {
    const header = view(bytes);
    if (u32(header, 0) !== 0xe011cfd0 || u32(header, 4) !== 0xe11ab1a1) invalid();
    const sectorSize = 2 ** u16(header, 30);
    if (![512, 4096].includes(sectorSize) || u16(header, 32) !== 6) invalid();
    const sectors = bytes.length / sectorSize - 1;
    const sector = id => {
      if (id >= sectors) invalid();
      return bytes.subarray((id + 1) * sectorSize, (id + 2) * sectorSize);
    };
    const fat = new Uint32Array(sectors);
    let filled = 0;
    let difat = header, next = u32(header, 68);
    for (let i = 0; filled < sectors; i++) {
      if (i > sectors) invalid();
      const limit = i === 0 ? 512 : sectorSize - 4;
      for (let offset = i === 0 ? 76 : 0; offset < limit && filled < sectors; offset += 4) {
        const block = view(sector(u32(difat, offset)));
        for (let j = 0; j < sectorSize && filled < sectors; j += 4) fat[filled++] = u32(block, j);
      }
      if (filled < sectors) {
        difat = view(sector(next));
        next = u32(difat, sectorSize - 4);
      }
    }
    function chain(id, size, mini = false) {
      const step = mini ? 64 : sectorSize;
      if (size > bytes.length) invalid();
      const ids = [], seen = new Set();
      while (id !== 0xfffffffe && (size === undefined || ids.length * step < size)) {
        if (seen.has(id) || id >= (mini ? miniStream.length / 64 : sectors)) invalid();
        seen.add(id);
        ids.push(id);
        id = mini ? u32(miniFat, id * 4) : fat[id];
      }
      if (ids.length * step < size) invalid();
      const result = new Uint8Array(ids.length * step);
      ids.forEach((n, i) => result.set(mini ? miniStream.subarray(n * 64, n * 64 + 64) : sector(n), i * step));
      return result.subarray(0, size);
    }
    const directory = chain(u32(header, 48));
    const dir = view(directory);
    const miniFat = view(chain(u32(header, 60), u32(header, 64) * sectorSize));
    const miniStream = chain(u32(dir, 116), u32(dir, 120));
    return name => {
      for (let p = 128; p + 128 <= directory.length; p += 128) {
        if (directory[p + 66] !== 2 || u16(dir, p + 64) !== name.length * 2 + 2) continue;
        if (decode(directory.subarray(p, p + name.length * 2), 'utf-16le') !== name) continue;
        const size = u32(dir, p + 120);
        return chain(u32(dir, p + 116), size, size < 4096);
      }
      invalid();
    };
  }

  // MS-DOC §2.4.1。文字位置から本文ストリームの各断片を参照し、ヘッダー等は除く。
  function docText(bytes) {
    const stream = compoundFile(bytes);
    const word = stream('WordDocument');
    const fib = view(word);
    const flags = u16(fib, 10);
    if (u16(fib, 0) !== 0xa5ec || u16(fib, 2) < 0xc1 || flags & 0x8100) invalid();
    const length = u32(fib, 76);
    if (length > maxBytes) invalid();
    const table = stream(flags & 0x200 ? '1Table' : '0Table');
    const start = u32(fib, 0x1a2);
    const clx = view(table.subarray(start, start + u32(fib, 0x1a6)));
    let p = 0;
    while (clx.getUint8(p) === 1) p += 3 + u16(clx, p + 1);
    if (clx.getUint8(p) !== 2) invalid();
    const count = (u32(clx, p + 1) - 4) / 12;
    p += 5;
    if (!Number.isInteger(count) || count < 1 || p + 4 + count * 12 > clx.byteLength) invalid();
    let text = '';
    for (let i = 0; i < count && text.length < length; i++) {
      const from = u32(clx, p + i * 4);
      const to = Math.min(length, u32(clx, p + i * 4 + 4));
      if (from !== text.length || to <= from) invalid();
      const fc = u32(clx, p + (count + 1) * 4 + i * 8 + 2);
      const compressed = Boolean(fc & 0x40000000);
      const pos = (fc & 0x3fffffff) / (compressed ? 2 : 1);
      const end = pos + (to - from) * (compressed ? 1 : 2);
      if (!Number.isInteger(pos) || end > word.length) invalid();
      text += decode(word.subarray(pos, end), compressed ? 'windows-1252' : 'utf-16le');
    }
    if (text.length !== length) invalid();
    // フィールドの命令は出力せず、保存済みの表示結果だけを採用する。
    const fields = [];
    let hidden = 0, output = '';
    for (const ch of text) {
      if (ch === '\x13') { fields.push(true); hidden++; }
      else if (ch === '\x14' && fields.at(-1)) { fields[fields.length - 1] = false; hidden--; }
      else if (ch === '\x15') { if (fields.pop()) hidden--; }
      else if (!hidden) output += ch;
    }
    if (fields.length || output.includes('\x07')) {
      fail('旧形式のWordに表など未対応の要素があります。DOCXまたはTXTで保存し直してください。');
    }
    return output.replace(/\r$/, '').replace(/[\r\v\f\x0e]/g, '\n')
      .replace(/[\x01-\x06\x08]/g, '').replace(/\x1e/g, '\u2011').replace(/\x1f/g, '\u00ad');
  }

  F.readWord = async (bytes, name) => {
    if (bytes.length > maxBytes) fail('1ファイルは20MBまでです。');
    const docx = /\.docx$/i.test(name);
    let text;
    try {
      text = docx ? docxText(await documentXml(bytes)) : docText(bytes);
    } catch (error) {
      if (error.constructor === Error) throw error;
      invalid();
    }
    if (!text.trim() || text.includes('\0')) fail('読み取れるWord本文がありません。');
    return { text, encoding: docx ? 'docx' : 'doc' };
  };
})(window.ScriptFormatter);
