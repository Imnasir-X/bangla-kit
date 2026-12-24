import { toEnglishDigits } from "./digits.js";
import { splitGraphemes } from "./graphemes.js";
import { fromBanglaDate } from "./gregorian.js";
import { normalizeBangla } from "./health.js";
import { monthOf, MONTHS } from "./internal/months.js";
import { matchNames } from "./names.js";

/** What a row of papers holds. */
export type PaperKind = "name" | "date";

/**
 * same: nothing to settle. marks: only a dot, a space or a hyphen differs. spelling: one person,
 * written differently. check: perhaps one person. different: another name or date. unreadable: a
 * date that could not be read. too-few: fewer than two papers have it.
 */
export type PaperVerdict =
  "too-few" | "same" | "marks" | "spelling" | "check" | "different" | "unreadable";

export interface PaperPart {
  text: string;
  /** True for the letters or words that are not the same on the other paper. */
  differs: boolean;
}

export interface PaperValue {
  /** What was typed. Empty when the paper does not have it. */
  input: string;
  /** The same text in parts, so that a page can mark what differs. */
  parts: PaperPart[];
  /** Words that another paper has and this one does not. */
  missing: string[];
  /** YYYY-MM-DD, for a date that could be read. */
  iso?: string;
}

export interface PaperCheck {
  verdict: PaperVerdict;
  values: PaperValue[];
  /** The day and the month changed places, such as 12/03/1999 and 03/12/1999. */
  swapped: boolean;
}

const two = (n: number): string => String(n).padStart(2, "0");

/** YYYY-MM-DD when the day exists. */
function isoOf(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  return year >= 1800 && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? `${year}-${two(month)}-${two(day)}`
    : null;
}

const ORDINAL = "(?:st|nd|rd|th|ই|শে|লা|রা|ঠা|এ)?";
const MONTH = `((?:${MONTHS.join("|")})[a-z]*)\\.?`;
const GAP = "[\\s,./-]*";
const DAY_FIRST = new RegExp(`^(\\d{1,2})${ORDINAL}${GAP}(?:of\\s+)?${MONTH}${GAP}(\\d{4})$`);
const MONTH_FIRST = new RegExp(`^${MONTH}${GAP}(\\d{1,2})${ORDINAL}[\\s,./-]+(\\d{4})$`);
const monthNumber = (word: string): number =>
  monthOf(/^[a-z]/.test(word) ? word.slice(0, 3) : word);

/**
 * Read a date as Bangladeshi papers write it, and give YYYY-MM-DD: 12/03/1999, 12-Mar-1999,
 * ১২ মার্চ ১৯৯৯, 1999-03-12, or a Bangla date such as ২২ কার্তিক ১৪৩৩. Numbers are read with the day
 * first, unless only the other way is a real date. Gives null for what is not a full, real date.
 *
 * @example readDate("১২/০৩/১৯৯৯") // "1999-03-12"
 */
export function readDate(text: string): string | null {
  if (typeof text !== "string") throw new TypeError("readDate expects a string");
  const s = toEnglishDigits(text.normalize("NFC"))
    .toLowerCase()
    .replace(/(?:খ্রিস্টাব্দ|খ্রি|ইং|সাল)?[ঃ:.\s]*$/u, "")
    .trim();
  let m = /^(\d{4})[\s./-]+(\d{1,2})[\s./-]+(\d{1,2})$/.exec(s);
  if (m) return isoOf(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[\s./-]+(\d{1,2})[\s./-]+(\d{4})$/.exec(s) ?? /^(\d\d)(\d\d)(\d{4})$/.exec(s);
  if (m) {
    const [a, b, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return isoOf(year, b, a) ?? isoOf(year, a, b);
  }
  m = DAY_FIRST.exec(s);
  if (m) return isoOf(Number(m[3]), monthNumber(m[2] as string), Number(m[1]));
  m = MONTH_FIRST.exec(s);
  if (m) return isoOf(Number(m[3]), monthNumber(m[1] as string), Number(m[2]));
  try {
    return fromBanglaDate(s).iso;
  } catch {
    return null;
  }
}

const isBangla = (s: string): boolean => /[\u0985-\u09B9]/.test(s);
/** The name as it looks: capital letters, extra spaces and invisible characters do not count. */
const lookOf = (s: string): string => normalizeBangla(s).toLowerCase().trim().replace(/\s+/g, " ");
/** The name without its marks. মো: with a colon and মো. are ways to type মোঃ. */
const plainOf = (s: string): string =>
  lookOf(s)
    .replace(/['’`]/g, "")
    .replace(/[\u0983:.,/-]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

/** For each item of a, its partner in b, or -1: the longest list of equal items in order. */
function partners(a: readonly string[], b: readonly string[]): number[] {
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const at = (i: number, j: number): number => (best[i] as number[])[j] as number;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      (best[i] as number[])[j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const out = new Array<number>(a.length).fill(-1);
  for (let i = 0, j = 0; i < a.length && j < b.length;)
    if (a[i] === b[j]) out[i++] = j++;
    else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  return out;
}

/** The letters of a word that another word does not have. The whole word when they are far apart. */
function markWord(word: string, other: string): PaperPart[] {
  const mine = splitGraphemes(word);
  const pairs = partners(mine.map(plainOf), splitGraphemes(other).map(plainOf));
  const same = pairs.filter((p) => p >= 0).length;
  if (same === mine.length || same * 4 < mine.length + splitGraphemes(other).length)
    return [{ text: word, differs: true }];
  return mine.map((text, i) => ({ text, differs: pairs[i] === -1 && plainOf(text) !== "" }));
}

function markName(name: string, other: string): Pick<PaperValue, "parts" | "missing"> {
  const words = name.trim().split(/\s+/);
  const theirs = other.trim().split(/\s+/);
  const pairs = partners(words.map(plainOf), theirs.map(plainOf));
  const parts: PaperPart[] = [];
  const missing: string[] = [];
  const add = (text: string, differs: boolean): void => {
    const last = parts[parts.length - 1];
    if (last?.differs === differs) last.text += text;
    else parts.push({ text, differs });
  };
  let j = 0;
  for (let i = 0; i <= words.length;) {
    // Up to the next word that both have.
    let end = i;
    while (end < words.length && pairs[end] === -1) end++;
    const next = end < words.length ? (pairs[end] as number) : theirs.length;
    if (i === end) missing.push(...theirs.slice(j, next));
    for (let k = i; k < end; k++) {
      if (k > 0) add(" ", false);
      const word = words[k] as string;
      if (end - i === next - j)
        for (const p of markWord(word, theirs[j + k - i] as string)) add(p.text, p.differs);
      else add(word, true);
    }
    if (end < words.length) add((end > 0 ? " " : "") + (words[end] as string), false);
    i = end + 1;
    j = next + 1;
  }
  return { parts, missing };
}

const WORST: readonly PaperVerdict[] = ["same", "marks", "spelling", "check", "different"];

function comparePair(a: string, b: string): PaperVerdict {
  if (lookOf(a) === lookOf(b)) return "same";
  if (plainOf(a) === plainOf(b)) return "marks";
  const { verdict } = matchNames(a, b);
  if (verdict !== "match") return verdict === "review" ? "check" : "different";
  // Letters of two scripts cannot be compared one by one.
  return isBangla(a) === isBangla(b) ? "spelling" : "same";
}

/**
 * Compare one row of a person's papers, such as the name on the NID, the birth certificate and the
 * SSC certificate, before an application is sent. Give "" for a paper that does not have it.
 *
 * It shows what differs. It cannot say which paper is right, and an office may accept a difference
 * or refuse one that is not marked. When more than half of the papers agree, only the others are
 * marked.
 *
 * @example comparePapers("name", ["MD. ABDUL KARIM", "MOHAMMAD ABDUL KARIM"]).verdict // "spelling"
 * @example comparePapers("date", ["12/03/1999", "১২ মার্চ ১৯৯৯"]).verdict // "same"
 */
export function comparePapers(kind: PaperKind, values: readonly string[]): PaperCheck {
  if (kind !== "name" && kind !== "date") throw new RangeError(`Unknown kind "${String(kind)}"`);
  if (!Array.isArray(values) || values.some((v) => typeof v !== "string"))
    throw new TypeError("comparePapers expects a list of strings");
  const isos = values.map((v) => (kind === "date" && v.trim() ? readDate(v) : null));
  const keys = values.map((v, i) => (kind === "date" ? (isos[i] ?? "") : plainOf(v)));
  const filled = [...values.keys()].filter((i) => (values[i] as string).trim() !== "");
  const like = (i: number, j: number): boolean =>
    kind === "date" || isBangla(values[i] as string) === isBangla(values[j] as string);

  let verdict: PaperVerdict = filled.length < 2 ? "too-few" : "same";
  let swapped = false;
  if (kind === "date" && filled.some((i) => isos[i] === null)) verdict = "unreadable";
  else
    for (const [n, i] of filled.entries())
      for (const j of filled.slice(n + 1)) {
        let pair: PaperVerdict;
        if (kind === "name") pair = comparePair(values[i] as string, values[j] as string);
        else {
          pair = keys[i] === keys[j] ? "same" : "different";
          const [year, month, day] = (keys[i] as string).split("-");
          if (pair === "different" && keys[j] === `${year}-${day}-${month}`) swapped = true;
        }
        if (WORST.indexOf(pair) > WORST.indexOf(verdict)) verdict = pair;
      }

  return {
    verdict,
    swapped,
    values: values.map((input, i): PaperValue => {
      const text = input.trim();
      const iso = isos[i] ? { iso: isos[i] } : {};
      const plain = { input, parts: text ? [{ text, differs: false }] : [], missing: [], ...iso };
      if (!text) return plain;
      if (kind === "date" && !isos[i]) return { ...plain, parts: [{ text, differs: true }] };
      const peers = filled.filter((j) => like(i, j) && keys[j] !== "");
      const usual = peers.filter((j) => keys[j] === keys[i]).length * 2 > peers.length;
      const count = (j: number): number => peers.filter((k) => keys[k] === keys[j]).length;
      const other = peers
        .filter((j) => keys[j] !== keys[i])
        .reduce<number | undefined>(
          (b, j) => (b === undefined || count(j) > count(b) ? j : b),
          undefined,
        );
      if (usual || other === undefined) return plain;
      if (kind === "date") return { ...plain, parts: [{ text, differs: true }] };
      return { input, ...markName(text, values[other] as string) };
    }),
  };
}

export interface Age {
  years: number;
  months: number;
  days: number;
}

/**
 * The exact age on a date, in full years, months and days, as job forms ask for it. Both dates are
 * "YYYY-MM-DD" (use `readDate` for anything else). A month is full when the same day comes round
 * again. If a month has no such day, it is full on the 1st of the next one: someone born on 29
 * February turns a year older on 1 March in an ordinary year.
 *
 * @example ageOn("1999-03-12", "2026-12-24") // { years: 27, months: 9, days: 12 }
 */
export function ageOn(birth: string, on: string): Age {
  const parse = (text: string): [number, number, number] => {
    if (typeof text !== "string" || !/^\d{4}-\d\d-\d\d$/.test(text) || readDate(text) !== text)
      throw new RangeError(`Not a date like "1999-03-12": "${String(text)}"`);
    return text.split("-").map(Number) as [number, number, number];
  };
  const [y, m, d] = parse(birth);
  const [year, month, day] = parse(on);
  if (on < birth) throw new RangeError("The birth date is after the other date");
  // When that month has no such day, the 1st of the next month counts.
  const dayAfter = (count: number): number => {
    const last = new Date(Date.UTC(y, m + count, 0)).getUTCDate();
    return Date.UTC(y, m - 1 + count + (d > last ? 1 : 0), d > last ? 1 : d);
  };
  const end = Date.UTC(year, month - 1, day);
  let full = (year - y) * 12 + month - m;
  if (dayAfter(full) > end) full--;
  return {
    years: Math.floor(full / 12),
    months: full % 12,
    days: Math.round((end - dayAfter(full)) / 86_400_000),
  };
}
