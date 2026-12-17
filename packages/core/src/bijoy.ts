import { BIJOY_OUTPUT_FIXES, BIJOY_TABLE } from "./bijoy-data.js";
import { normalizeBangla } from "./health.js";
import { HASANTA, RA, YA, ZWJ, ZWNJ, isConsonant, isIndepVowel } from "./internal/bn-chars.js";
import { parseClusters } from "./internal/clusters.js";

export interface BijoyOptions {
  /** Throw a RangeError (with the index) on dangling signs and characters that cannot be converted. */
  strict?: boolean;
}
export interface UnicodeToBijoyOptions extends BijoyOptions {
  /** Latin letters mean something else in Bijoy. "keep" (default) leaves them, "error" throws. */
  latin?: "keep" | "error";
}
export interface EncodingGuess {
  encoding: "unicode" | "bijoy" | "mixed" | "latin" | "empty";
  /** Share of letter-words that carry Bijoy-only glyphs, 0 to 1. */
  bijoyScore: number;
}
export interface RepairOptions {
  mode?: "auto" | "bijoy" | "visual-order";
}
export interface RepairResult {
  text: string;
  mode: "bijoy" | "visual-order" | "none";
  changed: boolean;
}

type Kind = "cons" | "vowel" | "pre" | "post" | "mod" | "has" | "reph" | "phala" | "other";
interface Entry {
  b: string;
  u: string;
  kind: Kind;
}
interface Token {
  u: string;
  kind: Kind;
  at: number;
  moved?: boolean;
}

const PRE_KARS = new Set(["\u09BF", "\u09C7", "\u09C8"]);
const POST_KARS = new Set(["\u09BE", "\u09C0", "\u09C1", "\u09C2", "\u09C3", "\u09C4", "\u09D7"]);
const MODS = new Set(["\u0981", "\u0982", "\u0983"]);
const PHALA = new Set(["\u09CD\u09B0", "\u09CD\u09AF", "\u09CD\u09B0\u09CD\u09AF"]);
const REPH = `${RA}${HASANTA}`;

function kindOf(u: string): Kind {
  if (u === HASANTA) return "has";
  if (u === REPH) return "reph";
  if (PHALA.has(u)) return "phala";
  if (PRE_KARS.has(u)) return "pre";
  if (POST_KARS.has(u)) return "post";
  if (MODS.has(u)) return "mod";
  const c = u[0];
  if (isConsonant(c)) return "cons";
  if (isIndepVowel(c)) return "vowel";
  return "other";
}

const NOT_EVIDENCE =
  /[\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u00C0-\u00C5\u00C7-\u00CF\u00D1-\u00D6\u00D9-\u00DD\u00E0-\u00E5\u00E7-\u00EF\u00F1-\u00F6\u00F9-\u00FD\u00AE\u2122\u00A9\u00B0\u00B2\u00B3\u00D7\u00AB\u00BB\u00B1\u00B5\u00B7\u00BC-\u00BF\u00F7\u00B9\u00BA\u00A1\u00A7\u00B6\u00A3\u00A5\u00A2]/;

interface Tables {
  decode: Map<string, Entry>;
  maxKey: number;
  encode: Map<string, string>;
  strong: Set<string>;
}
let tables: Tables | undefined;
function load(): Tables {
  if (tables) return tables;
  const decode = new Map<string, Entry>();
  const encode = new Map<string, string>();
  const strong = new Set<string>();
  let maxKey = 1;
  for (const [b, raw, flag] of BIJOY_TABLE) {
    const u = raw.normalize("NFC");
    if (flag !== "e") {
      decode.set(b, { b, u, kind: kindOf(u) });
      maxKey = Math.max(maxKey, b.length);
      for (const ch of b) {
        // Typographic punctuation, accented letters and common symbols (® ™ ° × « » ...) also appear in
        // ordinary European text, so they are not evidence on their own.
        if (ch > "\u007F" && !NOT_EVIDENCE.test(ch)) strong.add(ch);
      }
    }
    if (flag !== "d" && !encode.has(u)) encode.set(u, b);
  }
  tables = { decode, maxKey, encode, strong };
  return tables;
}

// Windows-1252 characters for the C1 control range, which is what text decoded as Latin-1 contains.
const CP1252: Readonly<Record<number, string>> = {
  0x80: "€",
  0x82: "‚",
  0x83: "ƒ",
  0x84: "„",
  0x85: "…",
  0x86: "†",
  0x87: "‡",
  0x88: "ˆ",
  0x89: "‰",
  0x8a: "Š",
  0x8b: "‹",
  0x8c: "Œ",
  0x8e: "Ž",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
  0x95: "•",
  0x96: "–",
  0x97: "—",
  0x98: "˜",
  0x99: "™",
  0x9a: "š",
  0x9b: "›",
  0x9c: "œ",
  0x9e: "ž",
  0x9f: "Ÿ",
};
const fromCp1252 = (s: string): string =>
  s.replace(/[\u0080-\u009F]/g, (c) => CP1252[c.charCodeAt(0)] ?? c);

const PHALA_RANK: Partial<Record<Kind, number>> = { phala: 0, post: 1, mod: 2 };

function tokenise(text: string, t: Tables): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < text.length;) {
    let hit: Entry | undefined;
    for (let len = Math.min(t.maxKey, text.length - i); len >= 1 && !hit; len--) {
      hit = t.decode.get(text.slice(i, i + len));
    }
    if (hit) {
      out.push({ u: hit.u, kind: hit.kind, at: i });
      i += hit.b.length;
    } else {
      const cp = text.codePointAt(i) as number;
      const ch = String.fromCodePoint(cp);
      out.push({ u: ch, kind: "other", at: i });
      i += ch.length;
    }
  }
  return out;
}

/** The end (exclusive) of the cluster that starts with the consonant token at `from`. */
function clusterEnd(tokens: Token[], from: number): number {
  let k = from + 1;
  for (;;) {
    while (tokens[k]?.kind === "phala") k++;
    if (tokens[k]?.kind === "has" && tokens[k + 1]?.kind === "cons") k += 2;
    else return k;
  }
}

const isBijoyAllowed = (ch: string): boolean =>
  ch <= "\u007F" ||
  /\s/.test(ch) ||
  (ch >= "\u0980" && ch <= "\u09FF") ||
  ch === ZWJ ||
  ch === ZWNJ;

/**
 * Convert Bijoy (SutonnyMJ ANSI) text to Unicode Bangla. BETA: the glyph table has not been verified
 * against the real font yet. Text that is already Unicode passes through unchanged, but ASCII letters
 * and digits are always read as Bijoy, so do not run English text through this.
 *
 * @example bijoyToUnicode("Avgvi †mvbvi evsjv") // "আমার সোনার বাংলা"
 */
export function bijoyToUnicode(input: string, opts: BijoyOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("bijoyToUnicode expects a string");
  const t = load();
  const strict = opts.strict === true;
  const tokens = tokenise(fromCp1252(input), t);

  // Within a cluster Unicode wants phala, then vowel signs, then ঁ ং ঃ; Bijoy text mixes them.
  for (let i = 0; i < tokens.length;) {
    if (PHALA_RANK[(tokens[i] as Token).kind] === undefined) {
      i++;
      continue;
    }
    let j = i;
    while (j < tokens.length && PHALA_RANK[(tokens[j] as Token).kind] !== undefined) j++;
    const run = tokens
      .slice(i, j)
      .map((tok, n) => ({ tok, n }))
      .sort(
        (a, b) =>
          (PHALA_RANK[a.tok.kind] as number) - (PHALA_RANK[b.tok.kind] as number) || a.n - b.n,
      );
    run.forEach((r, n) => (tokens[i + n] = r.tok));
    i = j;
  }

  // Pass A: ি ে ৈ are typed before the consonant but belong after it.
  for (let i = 0; i < tokens.length;) {
    const tok = tokens[i] as Token;
    if (tok.kind !== "pre" || tok.moved) {
      i++;
      continue;
    }
    if (tokens[i + 1]?.kind !== "cons") {
      if (strict) throw new RangeError(`Vowel sign without a consonant at index ${tok.at}`);
      i++;
      continue;
    }
    const end = clusterEnd(tokens, i + 1);
    tok.moved = true;
    tokens.splice(i, 1);
    tokens.splice(end - 1, 0, tok);
  }

  // Pass B: the reph glyph is typed after the consonant but is written before the whole cluster.
  for (let r = 0; r < tokens.length; r++) {
    const tok = tokens[r] as Token;
    if (tok.kind !== "reph") continue;
    let p = r - 1;
    while (p >= 0 && ["mod", "post", "pre"].includes((tokens[p] as Token).kind)) p--;
    while (p >= 0 && (tokens[p] as Token).kind === "phala") p--;
    if (p < 0 || (tokens[p] as Token).kind !== "cons") {
      if (strict) throw new RangeError(`Reph without a consonant at index ${tok.at}`);
      continue;
    }
    let s = p;
    while (s >= 2 && tokens[s - 1]?.kind === "has" && tokens[s - 2]?.kind === "cons") s -= 2;
    tokens.splice(r, 1);
    tokens.splice(s, 0, { ...tok, kind: "other" });
  }

  let out = "";
  for (const tok of tokens) {
    if (strict && tok.kind === "other" && !isBijoyAllowed(tok.u)) {
      throw new RangeError(`Cannot convert "${tok.u}" at index ${tok.at}`);
    }
    out += tok.u;
  }
  return out.normalize("NFC");
}

// ে and ৈ have a narrow glyph at the start of a word and a wide one inside it (the way the Bijoy
// keyboard types them). [base, verify via B0]
const E_START = "\u2020";
const E_MID = "\u2021";
const AI_START = "\u02C6";
const AI_MID = "\u2030";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Convert Unicode Bangla to Bijoy (SutonnyMJ ANSI), for print shops and old Word workflows. BETA:
 * the glyph table has not been verified against the real font yet. Conjuncts with no single glyph are
 * written with a visible hasanta (&), which reads back correctly.
 *
 * @example unicodeToBijoy("আমার সোনার বাংলা") // "Avgvi †mvbvi evsjv"
 */
export function unicodeToBijoy(input: string, opts: UnicodeToBijoyOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("unicodeToBijoy expects a string");
  const latin = opts.latin ?? "keep";
  if (latin !== "keep" && latin !== "error")
    throw new RangeError(`Unknown latin option "${String(latin)}"`);
  const strict = opts.strict === true;
  const { encode } = load();
  const g = (u: string): string | undefined => encode.get(u);
  const bad = (what: string, at: number): never => {
    throw new RangeError(`Cannot convert ${what} at index ${at}`);
  };

  let out = "";
  let seg = "";
  let wordStart = true;
  const flush = (): void => {
    for (const [a, b] of BIJOY_OUTPUT_FIXES) seg = seg.split(a).join(b);
    out += seg;
    seg = "";
  };

  for (const c of parseClusters(input.normalize("NFC"))) {
    if (c.kind === "other") {
      flush();
      wordStart = true;
      const ch = c.text;
      if (ch >= "\u09E6" && ch <= "\u09EF") out += String(BN_DIGITS.indexOf(ch));
      else if (ch === "\u0965") out += "||";
      else if (ch === ZWJ || ch === ZWNJ) out += "";
      else if (g(ch) !== undefined) out += g(ch);
      else if (/[A-Za-z]/.test(ch) && latin === "error") bad(`Latin letter "${ch}"`, c.start);
      else if (strict && ch >= "\u0980" && ch <= "\u09FF") bad(`"${ch}"`, c.start);
      else out += ch;
      continue;
    }
    const atWordStart = wordStart;
    wordStart = false;
    if (c.kind === "bn-vowel") {
      const v = g(c.text[0] as string);
      if (v === undefined) {
        if (strict) bad(`"${c.text[0]}"`, c.start);
        seg += c.text[0];
      } else seg += v;
      for (const m of c.mods) seg += g(m) as string;
      continue;
    }

    let pre = "";
    let post = "";
    const kars = [...c.kars];
    const cons = c.consonants;
    let body = "";
    // A glyph that already includes the vowel sign (রু, শু, হৃ ...), tried for the whole cluster.
    const first = kars[0];
    const joined = cons.join(HASANTA);
    const combo = first !== undefined ? g(joined + first) : undefined;
    if (combo !== undefined) {
      body = combo;
      kars.shift();
    } else {
      for (let i = 0; i < cons.length;) {
        const hasJoin = i > 0;
        let glyph: string | undefined;
        let used = 1;
        if (cons[i] === RA && cons[i + 1] === YA && c.text.includes(ZWJ)) {
          glyph = g(`${RA}${ZWJ}${HASANTA}${YA}`);
          used = 2;
        }
        for (let len = Math.min(cons.length - i, 4); len >= 2 && glyph === undefined; len--) {
          glyph = g(cons.slice(i, i + len).join(HASANTA));
          used = len;
        }
        if (glyph === undefined) {
          used = 1;
          const letter = cons[i] as string;
          if (hasJoin && letter === RA) glyph = g(`${HASANTA}${RA}`);
          else if (hasJoin && letter === YA) glyph = g(`${HASANTA}${YA}`);
          else glyph = g(letter);
          if (glyph === undefined) {
            if (strict) bad(`"${letter}"`, c.start);
            glyph = letter;
          }
          body += hasJoin && letter !== RA && letter !== YA ? `${g(HASANTA)}${glyph}` : glyph;
        } else {
          body += hasJoin ? `${g(HASANTA)}${glyph}` : glyph;
        }
        i += used;
      }
    }
    for (const k of kars) {
      if (k === "\u09CB" || k === "\u09CC") {
        pre += atWordStart ? E_START : E_MID;
        post += g(k === "\u09CB" ? "\u09BE" : "\u09D7") as string;
      } else if (k === "\u09C7") pre += atWordStart ? E_START : E_MID;
      else if (k === "\u09C8") pre += atWordStart ? AI_START : AI_MID;
      else if (PRE_KARS.has(k)) pre += g(k) as string;
      else post += g(k) ?? (strict ? bad(`"${k}"`, c.start) : k);
    }
    seg += pre + body + (c.reph ? (g(REPH) as string) : "") + post;
    for (const m of c.mods) seg += g(m) as string;
    if (c.finalHasanta) seg += g(HASANTA) as string;
  }
  flush();
  return out;
}

const ALLOW = new Set(
  "the and for with from that this are was pdf doc docx xls html http https www com org net gov page".split(
    " ",
  ),
);
const wordsOf = (text: string): string[] => text.split(/\s+/).filter((w) => w !== "");
const letterWord = (w: string): boolean => /[A-Za-z\u00C0-\u02FF\u0980-\u09FF]/.test(w);

/**
 * Guess whether text is Unicode Bangla, Bijoy, a mix or something else. Only words carrying
 * Bijoy-only glyphs (‡ † ˆ Š © ª ¨ ÿ ...) count as Bijoy, so a short plain-letter Bijoy phrase such as
 * "evsjv" looks like Latin. Best effort.
 */
export function detectBanglaEncoding(input: string): EncodingGuess {
  if (typeof input !== "string") throw new TypeError("detectBanglaEncoding expects a string");
  const text = fromCp1252(input);
  if (text.trim() === "") return { encoding: "empty", bijoyScore: 0 };
  const { strong } = load();
  let bn = 0;
  let letters = 0;
  for (const ch of text) {
    if (ch >= "\u0980" && ch <= "\u09FF" && !(ch >= "\u09E6" && ch <= "\u09EF")) {
      bn++;
      letters++;
    } else if (/[A-Za-z]/.test(ch)) letters++;
  }
  const words = wordsOf(text).filter(letterWord);
  const hits = words.filter((w) => [...w].some((ch) => strong.has(ch))).length;
  const bijoyScore = words.length === 0 ? 0 : Math.round((hits / words.length) * 1000) / 1000;
  if (bn > 0) {
    if (bijoyScore > 0) return { encoding: "mixed", bijoyScore };
    return { encoding: bn / letters >= 0.5 ? "unicode" : "mixed", bijoyScore };
  }
  return { encoding: bijoyScore >= 0.3 ? "bijoy" : "latin", bijoyScore };
}

/**
 * Best-effort repair of pasted Bangla: Bijoy gibberish becomes Unicode, and Unicode with marks in the
 * wrong order or stray invisible characters is normalised. Returns what it did. Check the result.
 *
 * @example repairBanglaText("evsjv‡`k wkÿv").text // "বাংলাদেশ শিক্ষা"
 */
export function repairBanglaText(input: string, opts: RepairOptions = {}): RepairResult {
  if (typeof input !== "string") throw new TypeError("repairBanglaText expects a string");
  const want = opts.mode ?? "auto";
  if (want !== "auto" && want !== "bijoy" && want !== "visual-order") {
    throw new RangeError(`Unknown mode "${String(want)}"`);
  }
  const { strong } = load();
  const done = (text: string, mode: RepairResult["mode"]): RepairResult => ({
    text,
    mode,
    changed: text !== input,
  });
  const convert = (text: string, all: boolean): string =>
    text
      .split(/(\s+)/)
      .map((w) => {
        if (w === "" || /^\s+$/.test(w) || (!letterWord(w) && !/\d/.test(w))) return w;
        if ([...w].some((ch) => strong.has(ch))) return bijoyToUnicode(w);
        if (!all) return w;
        const bare = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
        if (/^[A-Za-z]+$/.test(bare) && ALLOW.has(bare.toLowerCase()) && want === "auto") return w;
        return bijoyToUnicode(w);
      })
      .join("");

  if (want === "bijoy") return done(convert(input, true), "bijoy");
  if (want === "visual-order") return done(normalizeBangla(input), "visual-order");
  const guess = detectBanglaEncoding(input);
  if (guess.encoding === "bijoy") return done(convert(input, true), "bijoy");
  if (guess.encoding === "mixed" && guess.bijoyScore > 0)
    return done(convert(input, false), "bijoy");
  if (guess.encoding === "unicode" || guess.encoding === "mixed") {
    return done(normalizeBangla(input), "visual-order");
  }
  return done(input, "none");
}
