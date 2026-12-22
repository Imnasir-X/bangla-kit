// Convert Bijoy text inside a .docx, in the browser, with no upload and no dependency.
// Only text set in a Bijoy font is touched, so English in Arial or Times stays as it is.

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML = "http://www.w3.org/XML/1998/namespace";
const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/;

/** SutonnyMJ, SulekhaMJ and the other *MJ fonts are Bijoy. The *OMJ fonts are already Unicode. */
export const isBijoyFont = (name) => /MJ$/i.test(name.trim()) && !/OMJ$/i.test(name.trim());

// ---------- zip ----------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

function readZip(buffer) {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = buffer.byteLength - 22;
  const stop = Math.max(0, end - 65535);
  while (end >= stop && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) throw new Error("This is not a .docx file.");
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw new Error("This file is too large to read here.");
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("This .docx file is damaged.");
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const size = v.getUint32(p + 20, true);
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    entries.push({
      name: new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)),
      flags: v.getUint16(p + 8, true),
      method: v.getUint16(p + 10, true),
      time: v.getUint32(p + 12, true),
      crc: v.getUint32(p + 16, true),
      size: v.getUint32(p + 24, true),
      data: bytes.subarray(start, start + size),
    });
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return entries;
}

async function unpack(entry) {
  if (entry.flags & 1) throw new Error("This file is password protected.");
  if (entry.method === 0) return entry.data;
  if (entry.method !== 8) throw new Error("This .docx file uses an unsupported compression.");
  return pipe(entry.data, new DecompressionStream("deflate-raw"));
}

async function pack(entry, bytes) {
  return {
    ...entry,
    method: 8,
    crc: crc32(bytes),
    size: bytes.length,
    data: await pipe(bytes, new CompressionStream("deflate-raw")),
  };
}

function writeZip(entries) {
  const out = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name);
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(2, e.flags & ~8, true); // sizes are in the header, so no data descriptor
    common.setUint16(4, e.method, true);
    common.setUint32(6, e.time, true);
    common.setUint32(10, e.crc, true);
    common.setUint32(14, e.data.length, true);
    common.setUint32(18, e.size, true);
    common.setUint16(22, name.length, true);
    const sig = new Uint8Array([0x50, 0x4b, 3, 4]);
    out.push(sig, common.buffer, name, e.data);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), common.buffer, tail.buffer, name);
    offset += 30 + name.length + e.data.length;
  }
  const dir = new Blob(central);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, dir.size, true);
  end.setUint32(16, offset, true);
  return new Blob([...out, dir, end.buffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

// ---------- Word XML ----------

const child = (el, name) =>
  el ? [...el.children].find((c) => c.namespaceURI === W && c.localName === name) : undefined;
const val = (el) => el?.getAttributeNS(W, "val") ?? undefined;
const parse = (bytes) => {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("This .docx file is damaged.");
  return doc;
};

/** Returns prop(run, name): the nearest rPr child, looking at the run, its styles and the defaults. */
function resolver(stylesDoc) {
  const styles = new Map();
  let defaultParagraph;
  for (const s of stylesDoc?.getElementsByTagNameNS(W, "style") ?? []) {
    styles.set(s.getAttributeNS(W, "styleId"), s);
    const isDefault = ["1", "true"].includes(s.getAttributeNS(W, "default"));
    if (isDefault && s.getAttributeNS(W, "type") === "paragraph") defaultParagraph = s;
  }
  const defaults = stylesDoc?.getElementsByTagNameNS(W, "rPrDefault")[0];
  const chain = (start) => {
    const list = [];
    for (let s = start; s && !list.includes(s); s = styles.get(val(child(s, "basedOn"))))
      list.push(s);
    return list;
  };
  return (run, name) => {
    const own = child(run, "rPr");
    let p = run.parentElement;
    while (p && p.localName !== "p") p = p.parentElement;
    const pStyle = styles.get(val(child(child(p, "pPr"), "pStyle"))) ?? defaultParagraph;
    const places = [
      own,
      ...chain(styles.get(val(child(own, "rStyle")))).map((s) => child(s, "rPr")),
    ];
    places.push(...chain(pStyle).map((s) => child(s, "rPr")), child(defaults, "rPr"));
    for (const rPr of places) {
      const hit = child(rPr, name);
      if (!hit) continue;
      if (name !== "rFonts") return hit;
      if (["ascii", "hAnsi", "asciiTheme", "hAnsiTheme"].some((a) => hit.hasAttributeNS(W, a)))
        return hit;
    }
    return undefined;
  };
}

// The order Word requires for the children of rPr that this file writes or steps over.
const ORDER =
  "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath".split(
    " ",
  );
function put(rPr, name, prefix) {
  const old = child(rPr, name);
  if (old) return old;
  const el = rPr.ownerDocument.createElementNS(W, prefix + name);
  const at = ORDER.indexOf(name);
  const next = [...rPr.children].find((c) => ORDER.indexOf(c.localName) > at);
  rPr.insertBefore(el, next ?? null);
  return el;
}

function restyle(run, prop, font) {
  const prefix = run.prefix ? run.prefix + ":" : "";
  // Read everything before writing, so the run's own changes do not hide its styles.
  const copies = ["b", "i", "sz"].map((n) => [n + "Cs", val(prop(run, n)), prop(run, n)]);
  let rPr = child(run, "rPr");
  if (!rPr) {
    rPr = run.ownerDocument.createElementNS(W, prefix + "rPr");
    run.insertBefore(rPr, run.firstChild);
  }
  const fonts = put(rPr, "rFonts", prefix);
  for (const a of ["asciiTheme", "hAnsiTheme", "cstheme", "hint"]) fonts.removeAttributeNS(W, a);
  for (const a of ["ascii", "hAnsi", "cs"]) fonts.setAttributeNS(W, prefix + a, font);
  // Word reads size, bold and italic for Bangla from the "complex script" twins.
  for (const [name, value, source] of copies) {
    if (!source) continue;
    const el = put(rPr, name, prefix);
    if (value === undefined) el.removeAttributeNS(W, "val");
    else el.setAttributeNS(W, prefix + "val", value);
  }
}

function convertPart(doc, prop, toUnicode, font, stats) {
  const runs = [...doc.getElementsByTagNameNS(W, "r")];
  let group = [];
  let paragraph;
  const flush = () => {
    if (group.length === 0) return;
    const all = group.map((g) => g.textContent).join("");
    const starts = [];
    let n = 0;
    for (const g of group) {
      starts.push(n);
      n += g.textContent.length;
    }
    // A word can be split over several runs. Convert it whole and keep it in the run it starts in.
    const out = group.map(() => "");
    for (const m of all.matchAll(/[ \t\r\n]+|[^ \t\r\n]+/g)) {
      let k = starts.length - 1;
      while (k > 0 && starts[k] > m.index) k--;
      const text = m[0].trim() === "" ? m[0] : toUnicode(m[0]);
      if (text !== m[0]) stats.words++;
      out[k] += text;
    }
    group.forEach((g, i) => {
      g.textContent = out[i];
      g.setAttributeNS(XML, "xml:space", "preserve");
    });
    group = [];
  };
  for (const run of runs) {
    let p = run.parentElement;
    while (p && p.localName !== "p") p = p.parentElement;
    if (p !== paragraph) {
      flush();
      if (paragraph) stats.text.push("\n");
      paragraph = p;
    }
    const fonts = prop(run, "rFonts");
    const name = fonts?.getAttributeNS(W, "ascii") || fonts?.getAttributeNS(W, "hAnsi") || "";
    const texts = [...run.children].filter((c) => c.namespaceURI === W && c.localName === "t");
    const plain = texts.map((t) => t.textContent).join("");
    const bijoy = isBijoyFont(name) && !/[\u0980-\u09FF]/.test(plain);
    if (isBijoyFont(name) && child(run, "sym")) stats.symbols++;
    if (bijoy && plain !== "") {
      stats.fonts.add(name);
      restyle(run, prop, font);
    }
    for (const c of run.children) {
      if (c.namespaceURI !== W || c.localName === "rPr") continue;
      if (c.localName === "t") {
        if (bijoy) group.push(c);
        else if (c.textContent !== "") flush();
        stats.text.push(c);
      } else if (["tab", "br", "cr", "drawing", "pict", "object", "sym"].includes(c.localName)) {
        flush();
        stats.text.push(c.localName === "tab" ? "\t" : c.localName === "br" ? "\n" : "");
      }
    }
  }
  flush();
  stats.text.push("\n");
}

/**
 * @param {ArrayBuffer} buffer the .docx file
 * @param {(s: string) => string} toUnicode bijoyToUnicode from bangla-kit
 * @returns {Promise<{ blob: Blob, words: number, symbols: number, fonts: string[], text: string }>}
 */
export async function convertDocx(buffer, toUnicode, font = "Nirmala UI") {
  const entries = readZip(buffer);
  const main = entries.find((e) => e.name === "word/document.xml");
  if (!main) throw new Error("This is not a Word .docx file.");
  const styles = entries.find((e) => e.name === "word/styles.xml");
  const prop = resolver(styles ? parse(await unpack(styles)) : undefined);
  const stats = { words: 0, symbols: 0, fonts: new Set(), text: [] };
  let text = "";
  for (const [i, entry] of entries.entries()) {
    if (!PARTS.test(entry.name)) continue;
    const doc = parse(await unpack(entry));
    const before = stats.words;
    stats.text = [];
    convertPart(doc, prop, toUnicode, font, stats);
    if (entry === main)
      text = stats.text.map((t) => (typeof t === "string" ? t : t.textContent)).join("");
    if (stats.words === before) continue;
    let xml = new XMLSerializer().serializeToString(doc);
    if (!xml.startsWith("<?xml"))
      xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + xml;
    entries[i] = await pack(entry, new TextEncoder().encode(xml));
  }
  const blob = writeZip(entries);
  return { blob, words: stats.words, symbols: stats.symbols, fonts: [...stats.fonts], text };
}
