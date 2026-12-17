import { toEnglishDigits } from "./digits.js";
import { DISTRICTS, DIVISIONS } from "./geo.js";
import { normalizeBangla } from "./health.js";
import { KHANDA_TA, NUKTA, YA, ZWJ, ZWNJ } from "./internal/bn-chars.js";
import { parseClusters, type Cluster } from "./internal/clusters.js";
import {
  BUILTIN_ROMAN,
  ISO_CONSONANTS,
  ISO_KARS,
  ISO_MODS,
  ISO_VOWELS,
  SIMPLE_CONSONANTS,
  SIMPLE_KARS,
  SIMPLE_MODS,
  SIMPLE_VOWELS,
} from "./romanize-data.js";

export interface RomanizeOptions {
  /** "simple" is readable ASCII spelling (default). "iso" is a strict transliteration based on ISO 15919. */
  scheme?: "simple" | "iso";
  /** Capitalise the first letter of the text, of each word, or nothing (default). */
  capitalize?: "none" | "first" | "words";
  /** Simple scheme: use official district and division spellings and a short list of common words. Default true. */
  dictionary?: boolean;
  /** Simple scheme: write ঁ as "n" or drop it (default). */
  chandrabindu?: "drop" | "n";
}

const JA = "জ";
const NYA = "ঞ";
const BA = "ব";
const RA_LETTER = "র";
const NGA = "ঙ";
const GA = "গ";
const KA = "ক";

let dictionary: Map<string, string> | undefined;
function lookup(word: string): string | undefined {
  if (!dictionary) {
    dictionary = new Map();
    for (const [bn, en] of Object.entries(BUILTIN_ROMAN)) dictionary.set(bn.normalize("NFC"), en);
    // Official names win over the word list, and keep their official capitals.
    for (const d of [...DIVISIONS, ...DISTRICTS]) dictionary.set(d.bn.normalize("NFC"), d.en);
  }
  return dictionary.get(word);
}

const letterOf = (table: Readonly<Record<string, string>>, letter: string): string =>
  table[letter] ?? table[letter.replace(NUKTA, "")] ?? "";

function simpleConsonants(c: Cluster): string {
  let s = c.reph ? "r" : "";
  c.consonants.forEach((letter, k) => {
    if (k > 0 && letter === YA) s += "y";
    else if (k > 0 && letter === BA) s += "w";
    else if (k === 1 && c.consonants[0] === JA && letter === NYA) s = s.slice(0, -1) + "gy";
    else if (k > 0 && c.consonants[k - 1] === NGA && letter === GA)
      s += ""; // ঙ্গ is "ng": বঙ্গ is "bongo"
    else if (k > 0 && c.consonants[k - 1] === NGA && letter === KA)
      s = s.slice(0, -2) + "nk"; // অঙ্ক is "onko"
    else s += letterOf(SIMPLE_CONSONANTS, letter);
  });
  return s;
}

function simpleWord(word: Cluster[], chandrabindu: "drop" | "n"): string {
  let out = "";
  let prevInherentO = false;
  const mods = (c: Cluster): string =>
    c.mods
      .map((m) => (m === "\u0981" ? (chandrabindu === "n" ? "n" : "") : (SIMPLE_MODS[m] ?? "")))
      .join("");
  word.forEach((c, idx) => {
    if (c.kind === "bn-vowel") {
      out += (SIMPLE_VOWELS[c.text[0] as string] ?? "") + mods(c);
      prevInherentO = false;
      return;
    }
    let vowel: string;
    if (c.kars.length > 0) {
      vowel = c.kars.map((k) => SIMPLE_KARS[k] ?? "").join("");
    } else if (c.finalHasanta || (c.consonants.length === 1 && c.consonants[0] === KHANDA_TA)) {
      vowel = "";
    } else if (idx === 0) {
      vowel = "o"; // R3 (also a one-cluster word)
    } else if (idx === word.length - 1) {
      // R1: a final cluster is silent unless it is a conjunct or carries ং ঃ.
      const conjunct = c.consonants.length + (c.reph ? 1 : 0) >= 2;
      vowel = conjunct || c.mods.some((m) => m !== "\u0981") ? "o" : "";
    } else {
      // R2: skip the "o" between an "o" and a cluster with a vowel sign (কলকাতা, সবজি).
      const next = word[idx + 1] as Cluster;
      vowel = prevInherentO && next.kars.length > 0 ? "" : "o";
    }
    prevInherentO = vowel === "o" && c.kars.length === 0;
    out += simpleConsonants(c) + vowel + mods(c);
  });
  return out;
}

function isoWord(word: Cluster[]): string {
  let out = "";
  for (const c of word) {
    if (c.kind === "bn-vowel") {
      out +=
        (ISO_VOWELS[c.text[0] as string] ?? "") + c.mods.map((m) => ISO_MODS[m] ?? "").join("");
      continue;
    }
    const units = [...(c.reph ? [RA_LETTER] : []), ...c.consonants];
    units.forEach((u, k) => {
      out += letterOf(ISO_CONSONANTS, u);
      if (k < units.length - 1) return; // joined to the next letter: no vowel
      if (c.kars.length > 0) out += c.kars.map((x) => ISO_KARS[x] ?? "").join("");
      else if (!c.finalHasanta && u !== KHANDA_TA) out += "a";
    });
    out += c.mods.map((m) => ISO_MODS[m] ?? "").join("");
  }
  return out;
}

function passthrough(text: string): string {
  if (text === ZWJ || text === ZWNJ) return "";
  if (text === "।") return ".";
  return toEnglishDigits(text);
}

function capitalise(s: string, mode: "first" | "words"): string {
  const re = mode === "first" ? /\p{L}/u : /(?<![\p{L}\p{M}'])\p{L}/gu;
  return s.replace(re, (c) => c.toUpperCase());
}

/**
 * Write Bangla in Latin letters.
 *
 * The default "simple" scheme is a readable Bangladeshi spelling: ASCII only, schwa heuristics for
 * the inherent "o", official spellings for district and division names. It is a heuristic and is
 * not pronunciation-perfect. The "iso" scheme is a strict, fully deterministic transliteration
 * based on ISO 15919 (it keeps every inherent "a").
 *
 * @example romanize("আমার সোনার বাংলা") // "amar sonar bangla"
 * @example romanize("কুমিল্লা") // "Cumilla"
 * @example romanize("বাংলাদেশ", { scheme: "iso" }) // "bāṁlādēśa"
 */
export function romanize(input: string, opts: RomanizeOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("romanize expects a string");
  const scheme = opts.scheme ?? "simple";
  if (scheme !== "simple" && scheme !== "iso")
    throw new RangeError(`Unknown scheme "${String(scheme)}"`);
  const cap = opts.capitalize ?? "none";
  if (cap !== "none" && cap !== "first" && cap !== "words") {
    throw new RangeError(`Unknown capitalize "${String(cap)}"`);
  }
  const chand = opts.chandrabindu ?? "drop";
  if (chand !== "drop" && chand !== "n")
    throw new RangeError(`Unknown chandrabindu "${String(chand)}"`);
  const useDict = scheme === "simple" && (opts.dictionary ?? true);

  const clusters = parseClusters(normalizeBangla(input));
  let out = "";
  for (let i = 0; i < clusters.length;) {
    const first = clusters[i] as Cluster;
    if (first.kind === "other") {
      out += passthrough(first.text);
      i++;
      continue;
    }
    let j = i;
    while (j < clusters.length && (clusters[j] as Cluster).kind !== "other") j++;
    const word = clusters.slice(i, j);
    const key = word
      .map((c) => c.text)
      .join("")
      .replace(/[\u200C\u200D]/g, "")
      .normalize("NFC");
    out +=
      (useDict ? lookup(key) : undefined) ??
      (scheme === "iso" ? isoWord(word) : simpleWord(word, chand));
    i = j;
  }
  out = scheme === "iso" ? out.normalize("NFC") : out;
  return cap === "none" ? out : capitalise(out, cap);
}
