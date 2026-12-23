import { bijoyToUnicode } from "./bijoy.js";
import { parseCsv } from "./internal/csv.js";
import {
  all,
  ancestor,
  attr,
  child,
  children,
  copyEl,
  escapeXml,
  isEl,
  newEl,
  parseXml,
  prefixFor,
  setAttr,
  setText,
  textOf,
  writeXml,
} from "./internal/xml.js";
import type { El } from "./internal/xml.js";
import { pack, readZip, unpack, writeZip } from "./internal/zip.js";
import type { ZipEntry } from "./internal/zip.js";

export type OfficeKind = "docx" | "xlsx" | "pptx";

export type OfficeNoteCode =
  /** Excel number cells in a Bijoy font. The font drew 123 as ১২৩. They now show 123. */
  | "numbers"
  /** Automatic list numbers in Word that a Bijoy font drew as Bangla digits. */
  | "list-numbers"
  /** Excel formulas that contain text in quotes. If that text is Bijoy, the formula needs editing. */
  | "formula-text"
  /** Symbols inserted from a Bijoy font that could not be read. */
  | "symbols";

/** Plain English for each note, to put after its count. */
export const OFFICE_NOTES: Readonly<Record<OfficeNoteCode, string>> = {
  numbers: "number cells now show 123, not ১২৩",
  "list-numbers": "automatic list numbers now show 1, not ১",
  "formula-text": "formulas contain text in quotes, check them",
  symbols: "inserted symbols were left as they are",
};

export interface ConvertOfficeOptions {
  /** The Unicode font for the converted text. Default "Nirmala UI", which Windows 8 and later has. */
  font?: string;
  /**
   * More font names to treat as Bijoy, besides every name that ends in MJ (SutonnyMJ, SulekhaMJ and
   * so on). They must use the same keyboard layout as SutonnyMJ. Names ending in OMJ are Unicode.
   */
  bijoyFonts?: readonly string[];
}

export interface ConvertedOffice {
  /** The new file. The input is never changed. */
  file: Uint8Array<ArrayBuffer>;
  kind: OfficeKind;
  /** Number of words that changed. 0 means the file had no Bijoy text. */
  words: number;
  /** The Bijoy fonts that were found. */
  fonts: string[];
  /** The text of the new file, for a preview or a search index. */
  text: string;
  /** Words that may not have converted fully, for a person to check. At most 200. */
  check: string[];
  notes: { code: OfficeNoteCode; count: number }[];
}

/**
 * SutonnyMJ, SulekhaMJ and the other *MJ fonts hold Bijoy text. *OMJ fonts are already Unicode.
 *
 * @example isBijoyFont("SutonnyMJ") // true
 */
export function isBijoyFont(name: string): boolean {
  const n = name.trim();
  return /MJ$/i.test(n) && !/OMJ$/i.test(n);
}

const MIME: Record<OfficeKind, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
/** The media type for a kind of file, for a download or an HTTP response. */
export const officeMimeType = (kind: OfficeKind): string => MIME[kind];

// What a finished word should not contain: Latin letters and the marks Bijoy uses as letters.
const LEFTOVER = /[A-Za-z\u0080-\u024F\u02C6\u02DC\u2020-\u2022\u2030-\u203A\u20AC\u2122\uFFFD]/;
const HAS_BANGLA = /[\u0980-\u09FF]/;

class Job {
  words = 0;
  fonts = new Set<string>();
  check = new Set<string>();
  notes = new Map<OfficeNoteCode, number>();
  private readonly extra: Set<string>;
  constructor(
    readonly font: string,
    extra: readonly string[],
  ) {
    this.extra = new Set(extra.map((f) => f.trim().toLowerCase()));
  }
  isBijoy(name: string | undefined): boolean {
    return name !== undefined && (isBijoyFont(name) || this.extra.has(name.trim().toLowerCase()));
  }
  note(code: OfficeNoteCode): void {
    this.notes.set(code, (this.notes.get(code) ?? 0) + 1);
  }
  /** Convert pieces of one text. A word split over pieces is converted whole, into its first piece. */
  convert(pieces: readonly string[]): string[] {
    const whole = pieces.join("");
    const starts: number[] = [];
    let n = 0;
    for (const p of pieces) {
      starts.push(n);
      n += p.length;
    }
    const out = pieces.map(() => "");
    let k = 0;
    for (const m of whole.matchAll(/\s+|\S+/g)) {
      while (k + 1 < starts.length && (starts[k + 1] as number) <= m.index) k++;
      let word = m[0];
      if (word.trim() !== "") {
        word = bijoyToUnicode(word);
        if (word !== m[0]) this.words++;
        if (LEFTOVER.test(word) && this.check.size < 200) this.check.add(word);
      }
      out[k] += word;
    }
    return out;
  }
  one(text: string): string {
    return this.convert([text])[0] as string;
  }
}

// ---------- the package ----------

class Package {
  private readonly docs = new Map<string, El>();
  private readonly changed = new Set<string>();
  constructor(private readonly entries: ZipEntry[]) {}
  names(pattern: RegExp): string[] {
    return this.entries.map((e) => e.name).filter((n) => pattern.test(n));
  }
  async xml(name: string): Promise<El | undefined> {
    const known = this.docs.get(name);
    if (known) return known;
    const entry = this.entries.find((e) => e.name === name);
    if (!entry) return undefined;
    const doc = parseXml(
      new TextDecoder("utf-8", { fatal: true }).decode(await unpack(entry)).replace(/^\uFEFF/, ""),
    );
    this.docs.set(name, doc);
    return doc;
  }
  touch(name: string): void {
    this.changed.add(name);
  }
  async save(): Promise<Uint8Array<ArrayBuffer>> {
    const out: ZipEntry[] = [];
    for (const e of this.entries)
      out.push(
        this.changed.has(e.name)
          ? await pack(
              e.name,
              new TextEncoder().encode(writeXml(this.docs.get(e.name) as El)),
              e.time,
            )
          : e,
      );
    return writeZip(out);
  }
}

// ---------- Word ----------

const W = [
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
];
const WORD_PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/;

// The order Word requires for the children of rPr.
const RPR_ORDER =
  "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange".split(
    " ",
  );
function putInOrder(rPr: El, w: string, name: string): El {
  const old = child(rPr, w + name);
  if (old) return old;
  const el = newEl(w + name, rPr);
  const at = RPR_ORDER.indexOf(name);
  const next = rPr.kids.findIndex((k) => isEl(k) && RPR_ORDER.indexOf(k.tag.slice(w.length)) > at);
  rPr.kids.splice(next < 0 ? rPr.kids.length : next, 0, el);
  return el;
}

const fontOf = (fonts: El | undefined, w: string): string | undefined =>
  attr(fonts, w + "ascii") ?? attr(fonts, w + "hAnsi");

type Prop = (run: El, name: string) => El | undefined;

/** Finds a run property the way Word does: the run, its character style, paragraph style, defaults. */
function wordResolver(styles: El | undefined, w: string): Prop {
  const byId = new Map<string, El>();
  let base: El | undefined;
  for (const s of styles ? all(styles, w + "style") : []) {
    byId.set(attr(s, w + "styleId") ?? "", s);
    if (["1", "true"].includes(attr(s, w + "default") ?? "") && attr(s, w + "type") === "paragraph")
      base = s;
  }
  const defaults = styles && child(all(styles, w + "rPrDefault")[0], w + "rPr");
  const chain = (start: El | undefined): El[] => {
    const list: El[] = [];
    let s = start;
    while (s && !list.includes(s)) {
      list.push(s);
      s = byId.get(attr(child(s, w + "basedOn"), w + "val") ?? "");
    }
    return list;
  };
  const style = (ref: El | undefined): El | undefined => byId.get(attr(ref, w + "val") ?? "");
  return (run, name) => {
    const own = child(run, w + "rPr");
    const pPr = child(ancestor(run, w + "p"), w + "pPr");
    const places = [
      own,
      ...chain(style(child(own, w + "rStyle"))).map((s) => child(s, w + "rPr")),
      ...chain(style(child(pPr, w + "pStyle")) ?? base).map((s) => child(s, w + "rPr")),
      defaults,
    ];
    for (const rPr of places) {
      const hit = child(rPr, w + name);
      if (!hit) continue;
      const names = ["ascii", "hAnsi", "asciiTheme", "hAnsiTheme"];
      if (name !== "rFonts" || names.some((a) => attr(hit, w + a) !== undefined)) return hit;
    }
    return undefined;
  };
}

function setWordFont(fonts: El, w: string, font: string): void {
  for (const a of ["asciiTheme", "hAnsiTheme", "cstheme", "hint"]) setAttr(fonts, w + a, undefined);
  for (const a of ["ascii", "hAnsi", "cs"]) setAttr(fonts, w + a, font);
}

function restyleRun(run: El, prop: Prop, w: string, font: string): void {
  // Word reads size, bold and italic for Bangla from the "complex script" twins. Read all of them
  // before writing, so the run's own changes do not hide its styles.
  const twins = ["b", "i", "sz"].map((n) => [n, prop(run, n)] as const);
  let rPr = child(run, w + "rPr");
  if (!rPr) {
    rPr = newEl(w + "rPr", run);
    run.kids.unshift(rPr);
  }
  setWordFont(putInOrder(rPr, w, "rFonts"), w, font);
  for (const [name, source] of twins)
    if (source) setAttr(putInOrder(rPr, w, name + "Cs"), w + "val", attr(source, w + "val"));
}

const CP1252 = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ";
/** A symbol inserted from a Bijoy font is a character of that font, stored as a number. */
function symbolChar(code: string | undefined): string | undefined {
  let n = parseInt(code ?? "", 16);
  if (n >= 0xf000 && n <= 0xf0ff) n -= 0xf000;
  if (!(n >= 0x20 && n <= 0xff)) return undefined;
  return n >= 0x80 && n <= 0x9f ? CP1252[n - 0x80] : String.fromCharCode(n);
}

async function convertWord(pkg: Package, job: Job): Promise<string> {
  const main = await pkg.xml("word/document.xml");
  const w = main && prefixFor(main, W);
  if (main === undefined || w === undefined) throw new Error("This Word file cannot be read");
  const styles = await pkg.xml("word/styles.xml");
  const prop = wordResolver(styles, w);
  let text = "";
  const parts = pkg.names(WORD_PARTS);
  for (const name of parts) {
    const doc = (await pkg.xml(name)) as El;
    const out = convertWordPart(doc, w, prop, job);
    if (out.changed) pkg.touch(name);
    if (name === "word/document.xml") text = out.text;
  }
  // The styles still name the old font. Change them last, because the runs above read them.
  for (const name of ["word/styles.xml", "word/numbering.xml"]) {
    const doc = await pkg.xml(name);
    if (!doc) continue;
    for (const fonts of all(doc, w + "rFonts")) {
      const font = fontOf(fonts, w);
      if (!job.isBijoy(font)) continue;
      job.fonts.add(font as string);
      setWordFont(fonts, w, job.font);
      pkg.touch(name);
      const level = ancestor(fonts, w + "lvl");
      const label = child(level, w + "lvlText");
      if (!label) continue;
      // "%1|" is the number and a Bijoy danda. Only the text around the number is converted.
      const old = attr(label, w + "val") ?? "";
      setAttr(
        label,
        w + "val",
        old.replace(/%\d|[^%]+|%/g, (m) => (m.startsWith("%") ? m : job.one(m))),
      );
      if (/%\d/.test(old)) job.note("list-numbers");
    }
  }
  return text;
}

function convertWordPart(
  doc: El,
  w: string,
  prop: Prop,
  job: Job,
): { changed: boolean; text: string } {
  const text: (string | El)[] = [];
  let changed = false;
  let group: El[] = [];
  let paragraph: El | undefined;
  const flush = (): void => {
    const out = job.convert(group.map(textOf));
    group.forEach((g, i) => setText(g, out[i] as string));
    group = [];
  };
  const isText = (c: El): boolean => c.tag === w + "t" || c.tag === w + "delText";
  let revision: El | undefined;
  for (const run of all(doc, w + "r")) {
    const p = ancestor(run, w + "p");
    // A tracked deletion and the insertion beside it are two texts, not one word.
    const change = ancestor(run, w + "del") ?? ancestor(run, w + "ins");
    if (change !== revision) flush();
    revision = change;
    if (p !== paragraph) {
      flush();
      if (paragraph) text.push("\n");
      paragraph = p;
    }
    for (const sym of children(run, w + "sym")) {
      const font = attr(sym, w + "font");
      if (!job.isBijoy(font)) continue;
      const ch = symbolChar(attr(sym, w + "char"));
      if (ch === undefined) {
        job.note("symbols");
        continue;
      }
      // As text, the symbol joins the letters around it and converts with them.
      const t = newEl(w + "t", run);
      setText(t, ch);
      run.kids[run.kids.indexOf(sym)] = t;
    }
    const font = fontOf(prop(run, "rFonts"), w);
    const plain = children(run).filter(isText).map(textOf).join("");
    const bijoy = job.isBijoy(font) && !HAS_BANGLA.test(plain);
    if (bijoy && plain !== "") {
      job.fonts.add(font as string);
      restyleRun(run, prop, w, job.font);
      changed = true;
    }
    for (const c of children(run)) {
      if (isText(c)) {
        if (bijoy) group.push(c);
        else if (textOf(c) !== "") flush();
        if (c.tag === w + "t") text.push(c);
      } else if (c.tag !== w + "rPr" && c.tag !== w + "lastRenderedPageBreak") {
        flush();
        text.push(c.tag === w + "tab" ? "\t" : c.tag === w + "br" ? "\n" : "");
      }
    }
  }
  flush();
  return { changed, text: text.map((t) => (typeof t === "string" ? t : textOf(t))).join("") };
}

// ---------- shapes and text boxes in Excel and PowerPoint ----------

const A = [
  "http://schemas.openxmlformats.org/drawingml/2006/main",
  "http://purl.oclc.org/ooxml/drawingml/main",
];

function convertDrawing(doc: El, job: Job, themeFont: string | undefined): string | undefined {
  // Slides declare the prefix on the root. Charts can declare it deeper, always as "a".
  const a = prefixFor(doc, A) ?? "a:";
  const text: string[] = [];
  let changed = false;
  for (const p of all(doc, a + "p")) {
    let group: El[] = [];
    const line: (string | El)[] = [];
    const flush = (): void => {
      const out = job.convert(group.map(textOf));
      group.forEach((g, i) => {
        setText(g, out[i] as string);
        setAttr(g, "xml:space", undefined); // not allowed on a:t
      });
      group = [];
    };
    for (const r of children(p)) {
      if (r.tag !== a + "r" && r.tag !== a + "fld") {
        if (r.tag === a + "br") {
          flush();
          line.push("\n");
        }
        continue;
      }
      const t = child(r, a + "t");
      if (!t) continue;
      line.push(t);
      let rPr = child(r, a + "rPr");
      const level = Number(attr(child(p, a + "pPr"), "lvl") ?? 0) + 1;
      const list = child(p.parent, a + "lstStyle");
      const own =
        attr(child(rPr, a + "latin"), "typeface") ??
        attr(
          child(child(child(list, `${a}lvl${level}pPr`), a + "defRPr"), a + "latin"),
          "typeface",
        );
      const font = own === undefined || own.startsWith("+mn") ? themeFont : own;
      const plain = textOf(t);
      if (!job.isBijoy(font) || HAS_BANGLA.test(plain)) {
        if (plain !== "") flush();
        continue;
      }
      if (plain === "") continue;
      group.push(t);
      job.fonts.add(font as string);
      changed = true;
      if (!rPr) {
        rPr = newEl(a + "rPr", r);
        r.kids.unshift(rPr);
      }
      for (const tag of ["latin", "cs"]) {
        let el = child(rPr, a + tag);
        if (!el) {
          // latin, ea, cs and sym come after the fill and effects, before links.
          el = newEl(a + tag, rPr);
          const after = ["sym", "hlinkClick", "hlinkMouseOver", "rtl", "extLst"].concat(
            tag === "latin" ? ["ea", "cs"] : [],
          );
          const at = rPr.kids.findIndex((k) => isEl(k) && after.includes(k.tag.slice(a.length)));
          rPr.kids.splice(at < 0 ? rPr.kids.length : at, 0, el);
        }
        el.attrs = [["typeface", ""]];
        setAttr(el, "typeface", job.font);
      }
    }
    flush();
    text.push(line.map((t) => (typeof t === "string" ? t : textOf(t))).join(""));
  }
  // Fonts named in list styles and table styles, after the runs have read them.
  for (const el of all(doc, a + "latin", a + "cs"))
    if (job.isBijoy(attr(el, "typeface"))) {
      el.attrs = [["typeface", ""]];
      setAttr(el, "typeface", job.font);
      changed = true;
    }
  return changed ? text.join("\n") : undefined;
}

async function convertSlides(pkg: Package, job: Job): Promise<string> {
  const theme = await pkg.xml("ppt/theme/theme1.xml");
  const minor = theme && all(theme, "a:minorFont")[0];
  const themeFont = attr(child(minor, "a:latin"), "typeface");
  const text: string[] = [];
  const names = pkg.names(
    /^ppt\/(slides|notesSlides|slideLayouts|slideMasters|charts|diagrams)\/[^/]+\.xml$/,
  );
  const number = (n: string): number => Number(/(\d+)\.xml$/.exec(n)?.[1] ?? 0);
  for (const name of names.sort((x, y) => number(x) - number(y))) {
    const doc = (await pkg.xml(name)) as El;
    const out = convertDrawing(doc, job, themeFont);
    if (out === undefined) continue;
    pkg.touch(name);
    if (name.startsWith("ppt/slides/")) text.push(out);
  }
  return text.join("\n\n");
}

// ---------- Excel ----------

const S = [
  "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  "http://purl.oclc.org/ooxml/spreadsheetml/main",
];

async function convertExcel(pkg: Package, job: Job): Promise<string> {
  const styles = await pkg.xml("xl/styles.xml");
  const s = styles && prefixFor(styles, S);
  if (styles === undefined || s === undefined) throw new Error("This Excel file cannot be read");
  const fonts = children(child(child(styles, s + "styleSheet"), s + "fonts"), s + "font").map((f) =>
    attr(child(f, s + "name"), "val"),
  );
  const cellFont = children(child(child(styles, s + "styleSheet"), s + "cellXfs"), s + "xf").map(
    (x) => fonts[Number(attr(x, "fontId") ?? 0)],
  );
  const fontOfCell = (c: El): string | undefined => cellFont[Number(attr(c, "s") ?? 0)];

  /** Converts a shared string, an inline string or a comment. Returns whether anything changed. */
  const convertString = (si: El, font: string | undefined): boolean => {
    let group: El[] = [];
    let changed = false;
    const flush = (): void => {
      const out = job.convert(group.map(textOf));
      group.forEach((g, i) => setText(g, out[i] as string));
      group = [];
    };
    for (const k of children(si)) {
      if (k.tag !== s + "t" && k.tag !== s + "r") continue;
      const t = k.tag === s + "t" ? k : child(k, s + "t");
      if (!t) continue;
      const own = k === t ? undefined : child(child(k, s + "rPr"), s + "rFont");
      const name = own ? attr(own, "val") : font;
      const plain = textOf(t);
      if (job.isBijoy(name) && !HAS_BANGLA.test(plain) && plain !== "") {
        job.fonts.add(name as string);
        group.push(t);
        changed = true;
      } else if (plain !== "") flush();
      if (own && job.isBijoy(name)) {
        setAttr(own, "val", job.font);
        changed = true;
      }
    }
    flush();
    return changed;
  };

  const sheets: { name: string; doc: El; cells: El[] }[] = [];
  for (const name of pkg.names(/^xl\/worksheets\/[^/]+\.xml$/)) {
    const doc = (await pkg.xml(name)) as El;
    sheets.push({ name, doc, cells: all(doc, s + "c") });
  }
  const shared = await pkg.xml("xl/sharedStrings.xml");
  const sst = child(shared, s + "sst");
  const items = children(sst, s + "si");
  const plainText = (si: El): string =>
    children(si)
      .map((k) => (k.tag === s + "t" ? k : k.tag === s + "r" ? child(k, s + "t") : undefined))
      .map((t) => (t ? textOf(t) : ""))
      .join("");

  // One shared string can be used by a Bijoy cell and by an English one. Those need two versions.
  const uses = new Map<number, { bijoy?: string; other: boolean }>();
  for (const { cells } of sheets)
    for (const c of cells) {
      if (attr(c, "t") !== "s") continue;
      const i = Number(textOf(child(c, s + "v") ?? c));
      const use = uses.get(i) ?? { other: false };
      const font = fontOfCell(c);
      if (job.isBijoy(font)) use.bijoy = font as string;
      else use.other = true;
      uses.set(i, use);
    }
  const moved = new Map<number, number>();
  let count = items.length;
  items.forEach((si, i) => {
    const use = uses.get(i) ?? { other: true };
    if (use.bijoy !== undefined && use.other) {
      const copy = copyEl(si, sst as El);
      if (convertString(copy, use.bijoy)) {
        (sst as El).kids.push(copy);
        items.push(copy);
        moved.set(i, count++);
        pkg.touch("xl/sharedStrings.xml");
      }
    }
    if (convertString(si, use.other ? undefined : use.bijoy)) pkg.touch("xl/sharedStrings.xml");
  });
  if (moved.size > 0 && attr(sst, "uniqueCount") !== undefined)
    setAttr(sst as El, "uniqueCount", String(count));

  const text: string[] = [];
  let quoted = 0;
  const columns: [string, string][] = [];
  for (const { name, doc, cells } of sheets) {
    const byRef = new Map<string, string>();
    let row: El | undefined;
    let line: string[] = [];
    for (const c of cells) {
      if (c.parent !== row) {
        if (row) text.push(line.join("\t"));
        row = c.parent;
        line = [];
      }
      const bijoy = job.isBijoy(fontOfCell(c));
      const type = attr(c, "t") ?? "n";
      const v = child(c, s + "v");
      let shown = v ? textOf(v) : "";
      if (type === "s" && v) {
        const i = Number(shown);
        const to = moved.get(i);
        if (bijoy && to !== undefined) {
          v.kids = [String(to)];
          pkg.touch(name);
        }
        const item = items[bijoy && to !== undefined ? to : i];
        shown = item ? plainText(item) : "";
        if (bijoy) byRef.set(attr(c, "r") ?? "", shown);
      } else if (type === "inlineStr") {
        const is = child(c, s + "is");
        if (is && convertString(is, fontOfCell(c))) pkg.touch(name);
        shown = is ? plainText(is) : "";
        if (bijoy) byRef.set(attr(c, "r") ?? "", shown);
      } else if (type === "str" && v && bijoy && !HAS_BANGLA.test(shown)) {
        shown = job.one(shown); // the last result of a formula
        setText(v, shown);
        setAttr(v, "xml:space", undefined);
        pkg.touch(name);
      } else if (type === "n" && v && bijoy) {
        job.fonts.add(fontOfCell(c) as string);
        job.note("numbers");
      }
      if (/"[^"]*[^\s"\d][^"]*"/.test(textOf(child(c, s + "f") ?? newEl("", c)))) quoted++;
      line.push(shown);
    }
    if (row) text.push(line.join("\t"));

    for (const hf of all(
      doc,
      ...["Header", "Footer"].flatMap((x) => [`${s}odd${x}`, `${s}even${x}`, `${s}first${x}`]),
    )) {
      const out = headerFooter(textOf(hf), job);
      if (out === textOf(hf)) continue;
      setText(hf, out);
      setAttr(hf, "xml:space", undefined);
      pkg.touch(name);
    }

    // Excel refuses a table whose column names differ from its header cells.
    const rels = await pkg.xml(name.replace(/([^/]+)$/, "_rels/$1.rels"));
    for (const rel of rels ? all(rels, "Relationship") : []) {
      if (!/\/table$/.test(attr(rel, "Type") ?? "")) continue;
      const path = (attr(rel, "Target") ?? "").replace(/^\.\.\//, "xl/").replace(/^\//, "");
      const table = await pkg.xml(path);
      const root = table && child(table, s + "table");
      const at = /^([A-Z]+)(\d+)/.exec(attr(root, "ref") ?? "");
      if (!root || !at || attr(root, "headerRowCount") === "0") continue;
      const first = columnNumber(at[1] as string);
      children(child(root, s + "tableColumns"), s + "tableColumn").forEach((col, i) => {
        const now = byRef.get(columnName(first + i) + at[2]);
        const old = attr(col, "name");
        if (now === undefined || old === undefined || now === old) return;
        setAttr(col, "name", now);
        columns.push([old, now]);
        pkg.touch(path);
      });
    }
  }
  if (quoted > 0 && job.fonts.size > 0) job.notes.set("formula-text", quoted);
  if (columns.length > 0)
    for (const { name, doc } of sheets)
      for (const f of all(doc, s + "f")) {
        const old = textOf(f);
        const now = columns.reduce((t, [a, b]) => t.split(`[${a}]`).join(`[${b}]`), old);
        if (now === old) continue;
        setText(f, now);
        setAttr(f, "xml:space", undefined);
        pkg.touch(name);
      }

  for (const name of pkg.names(/^xl\/comments\/?[^/]*\.xml$/)) {
    const doc = (await pkg.xml(name)) as El;
    for (const t of all(doc, s + "text")) if (convertString(t, undefined)) pkg.touch(name);
  }
  for (const name of pkg.names(/^xl\/(drawings|charts)\/[^/]+\.xml$/)) {
    const out = convertDrawing((await pkg.xml(name)) as El, job, undefined);
    if (out === undefined) continue;
    pkg.touch(name);
    text.push(out);
  }
  for (const n of all(styles, s + "name"))
    if (job.isBijoy(attr(n, "val"))) {
      setAttr(n, "val", job.font);
      pkg.touch("xl/styles.xml");
    }
  return text.join("\n");
}

/** &"SutonnyMJ,Regular"Avwg sets the font for the text after it, up to the next section. */
function headerFooter(code: string, job: Job): string {
  let font: string | undefined;
  return code.replace(
    /&"([^",]*)([^"]*)"|&[LCR]|&\d+|&K[0-9A-F]{6}|&.|[^&]+/g,
    (m, name, style) => {
      if (name !== undefined) {
        font = name as string;
        if (!job.isBijoy(font)) return m;
        job.fonts.add(font);
        return `&"${job.font}${String(style)}"`;
      }
      if (/^&[LCR]$/.test(m)) font = undefined;
      return m.startsWith("&") || !job.isBijoy(font) || HAS_BANGLA.test(m) ? m : job.one(m);
    },
  );
}

const columnNumber = (name: string): number =>
  [...name].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
function columnName(n: number): string {
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26))
    out = String.fromCharCode(65 + ((k - 1) % 26)) + out;
  return out;
}

// ---------- the public functions ----------

/**
 * Convert the Bijoy text in a Word (.docx), Excel (.xlsx) or PowerPoint (.pptx) file to Unicode, and
 * keep everything else as it is. Only text set in a Bijoy font is changed, so English in Arial stays
 * English. Works in the browser and in Node, with no upload. BETA, like bijoyToUnicode: compare the
 * result with the original before you replace it.
 *
 * Old .doc, .xls and .ppt files must be saved as the new type first.
 *
 * @example const { file, words, check } = await convertOffice(await readFile("letter.docx"));
 */
export async function convertOffice(
  input: ArrayBuffer | Uint8Array,
  opts: ConvertOfficeOptions = {},
): Promise<ConvertedOffice> {
  if (!(input instanceof ArrayBuffer) && !ArrayBuffer.isView(input))
    throw new TypeError("convertOffice expects an ArrayBuffer or a Uint8Array");
  const bytes = new Uint8Array(input);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new Error(
      "This is an old .doc, .xls or .ppt file, or it has a password. Save it as .docx, .xlsx or .pptx first",
    );
  const pkg = new Package(readZip(bytes));
  const job = new Job(opts.font ?? "Nirmala UI", opts.bijoyFonts ?? []);
  const has = (name: string): boolean => pkg.names(/./).includes(name);
  let kind: OfficeKind;
  let text: string;
  if (has("word/document.xml")) {
    kind = "docx";
    text = await convertWord(pkg, job);
  } else if (has("xl/workbook.xml")) {
    kind = "xlsx";
    text = await convertExcel(pkg, job);
  } else if (has("ppt/presentation.xml")) {
    kind = "pptx";
    text = await convertSlides(pkg, job);
  } else throw new Error("This is not a .docx, .xlsx or .pptx file");
  return {
    file: await pkg.save(),
    kind,
    words: job.words,
    fonts: [...job.fonts],
    text,
    check: [...job.check],
    notes: [...job.notes].map(([code, count]) => ({ code, count })),
  };
}

/** Put several files in one .zip, for a single download. */
export async function zipFiles(
  files: readonly { name: string; data: Uint8Array }[],
): Promise<Uint8Array<ArrayBuffer>> {
  const entries: ZipEntry[] = [];
  for (const f of files) entries.push(await pack(f.name, new Uint8Array(f.data)));
  return writeZip(entries);
}

// ---------- tables ----------

export interface Sheet {
  name: string;
  /** Text of every cell. Empty cells are "", and rows can differ in length. */
  rows: string[][];
}

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL_STRICT = "http://purl.oclc.org/ooxml/officeDocument/relationships";

/**
 * Read the cells of an Excel .xlsx file, or of a CSV file, as text. Formulas give their last result.
 * Dates come out as Excel's day numbers, because Excel stores them that way. Nothing is uploaded.
 *
 * @example const [first] = await readSheets(await file.arrayBuffer());
 */
export async function readSheets(input: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  if (!(input instanceof ArrayBuffer) && !ArrayBuffer.isView(input))
    throw new TypeError("readSheets expects an ArrayBuffer or a Uint8Array");
  const bytes = new Uint8Array(input);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new Error("This is an old .xls file, or it has a password. Save it as .xlsx first");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("This file is not Excel or UTF-8 CSV. Save it as .xlsx first");
    }
    if (text.includes("\0")) throw new Error("This is not an Excel or CSV file");
    return [{ name: "CSV", rows: parseCsv(text) }];
  }
  const pkg = new Package(readZip(bytes));
  const book = await pkg.xml("xl/workbook.xml");
  const s = book && prefixFor(book, S);
  if (book === undefined || s === undefined) throw new Error("This is not an Excel .xlsx file");
  const r = prefixFor(book, [REL, REL_STRICT]) ?? "r:";
  const targets = new Map<string, string>();
  const rels = await pkg.xml("xl/_rels/workbook.xml.rels");
  for (const rel of rels ? all(rels, "Relationship") : []) {
    const to = attr(rel, "Target") ?? "";
    targets.set(attr(rel, "Id") ?? "", to.startsWith("/") ? to.slice(1) : `xl/${to}`);
  }
  // A string can be split into styled runs. Phonetic hints (rPh) are not part of the text.
  const plain = (el: El | undefined, p: string): string =>
    children(el)
      .map((k) => (k.tag === p + "t" ? k : k.tag === p + "r" ? child(k, p + "t") : undefined))
      .map((t) => (t ? textOf(t) : ""))
      .join("");
  const shared = await pkg.xml("xl/sharedStrings.xml");
  const sp = (shared && prefixFor(shared, S)) ?? "";
  const strings = children(child(shared, sp + "sst"), sp + "si").map((si) => plain(si, sp));

  const out: Sheet[] = [];
  for (const el of all(book, s + "sheet")) {
    const doc = await pkg.xml(targets.get(attr(el, r + "id") ?? "") ?? "");
    const p = doc && prefixFor(doc, S);
    if (doc === undefined || p === undefined) continue; // a chart sheet
    const rows: string[][] = [];
    for (const row of all(doc, p + "row")) {
      const cells: string[] = [];
      for (const c of children(row, p + "c")) {
        const at = /^[A-Z]+/.exec(attr(c, "r") ?? "");
        const col = at ? columnNumber(at[0]) - 1 : cells.length;
        while (cells.length < col) cells.push("");
        const type = attr(c, "t") ?? "n";
        const v = child(c, p + "v");
        let text = v ? textOf(v) : "";
        if (type === "s") text = strings[Number(text)] ?? "";
        else if (type === "inlineStr") text = plain(child(c, p + "is"), p);
        else if (type === "b") text = text === "1" ? "TRUE" : "FALSE";
        // A long phone number can be stored as 8.801712345678E12
        else if (type === "n" && /e/i.test(text)) text = String(Number(text));
        cells[col] = text;
      }
      const n = Number(attr(row, "r") ?? rows.length + 1) - 1;
      // Keep blank rows, so a row here has the number that Excel shows. A few files name a far row.
      while (rows.length < n && n < 1_048_576) rows.push([]);
      rows.push(cells);
    }
    out.push({ name: attr(el, "name") ?? "", rows });
  }
  return out;
}

/**
 * Make a plain .xlsx file. Text stays text, so 01712345678 keeps its zero and nothing runs as a
 * formula. The first row is bold and stays in view.
 */
export async function writeSheets(
  sheets: readonly { name: string; rows: readonly (readonly (string | number)[])[] }[],
): Promise<Uint8Array<ArrayBuffer>> {
  if (sheets.length === 0) throw new RangeError("writeSheets needs at least one sheet");
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = `xmlns="${S[0]}"`;
  const relType = `${REL}/`;
  const pkgRels = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  // XML cannot hold control characters, and Excel allows 32,767 characters in a cell.
  const clean = (t: string): string =>
    // eslint-disable-next-line no-control-regex
    escapeXml(t.replace(/[\0-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "").slice(0, 32767));
  const cell = (v: string | number, ref: string, style: string): string =>
    typeof v === "number" && Number.isFinite(v)
      ? `<c r="${ref}"${style}><v>${v}</v></c>`
      : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${clean(String(v))}</t></is></c>`;
  const sheet = (rows: readonly (readonly (string | number)[])[]): string => {
    const wide = rows.reduce((n, r) => Math.max(n, r.length), 1);
    const cols = Array.from({ length: wide }, (_, i) => {
      const longest = rows.reduce((n, r) => Math.max(n, String(r[i] ?? "").length), 8);
      return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(longest + 2, 60)}" customWidth="1"/>`;
    });
    const body = rows.map((r, y) => {
      const style = ` s="${y === 0 ? 1 : 2}"`;
      const cells = r.map((v, x) => cell(v, `${columnName(x + 1)}${y + 1}`, style));
      return `<row r="${y + 1}">${cells.join("")}</row>`;
    });
    return (
      `${head}<worksheet ${main}><sheetViews><sheetView workbookViewId="0">` +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${cols.join("")}</cols><sheetData>${body.join("")}</sheetData></worksheet>`
    );
  };
  // Excel's rules for a sheet name: 31 characters, none of []:*?/\, and no two alike.
  const names: string[] = [];
  for (const { name } of sheets) {
    const base =
      name
        .replace(/[[\]:*?/\\]/g, " ")
        .slice(0, 28)
        .trim() || "Sheet";
    let next = base;
    for (let i = 2; names.some((n) => n.toLowerCase() === next.toLowerCase()); i++)
      next = `${base} ${i}`;
    names.push(next);
  }
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const parts: Record<string, string> = {
    "[Content_Types].xml":
      `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      `<Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>` +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`,
        )
        .join("") +
      "</Types>",
    "_rels/.rels": `${head}<Relationships ${pkgRels}><Relationship Id="rId1" Type="${relType}officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml":
      `${head}<workbook ${main} xmlns:r="${REL}"><sheets>` +
      names
        .map((n, i) => `<sheet name="${escapeXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("") +
      "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels":
      `${head}<Relationships ${pkgRels}>` +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${relType}worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join("") +
      `<Relationship Id="rId${sheets.length + 1}" Type="${relType}styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml":
      `${head}<styleSheet ${main}><fonts count="2"><font><sz val="11"/><name val="Nirmala UI"/></font>` +
      '<font><b/><sz val="11"/><name val="Nirmala UI"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  };
  sheets.forEach((x, i) => (parts[`xl/worksheets/sheet${i + 1}.xml`] = sheet(x.rows)));
  return zipFiles(
    Object.entries(parts).map(([name, t]) => ({ name, data: new TextEncoder().encode(t) })),
  );
}
