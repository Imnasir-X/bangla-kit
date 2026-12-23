import { WORDS_0_99 } from "./data.js";
import { toEnglishDigits } from "./digits.js";
import { add, cmp, make, mul, q, sub, toDecimal } from "./internal/rational.js";
import type { Q } from "./internal/rational.js";
import { isValidPhone, parsePhone } from "./phone.js";
import { WORD_VARIANTS } from "./variants.js";

export type FigureKind =
  | "money"
  | "percent"
  | "day"
  | "month"
  | "year"
  | "hour"
  | "minute"
  | "data"
  | "date"
  | "time"
  | "id"
  | "number";

export interface Figure {
  /** As written in the text. */
  text: string;
  /** Exact: "1250", "12.5", "2026-12-25", "--12-25" for a date with no year, "10:30". */
  value: string;
  kind: FigureKind;
}

export interface CheckedFigure extends Figure {
  /**
   * found: the same figure is in the source. other-meaning: the number is there, but for something
   * else, such as 15% and 15 taka. not-found: it is not in the source.
   */
  status: "found" | "other-meaning" | "not-found";
  /** The nearest figure of the same kind in the source, to compare. */
  nearest?: Figure;
}

export interface AnswerCheck {
  /** True when every figure in the answer is in the source. It says nothing about the words. */
  ok: boolean;
  figures: CheckedFigure[];
}

const nfc = (s: string): string => s.normalize("NFC");
const SMALL = new Map<string, number>();
WORDS_0_99.forEach((w, i) => SMALL.set(nfc(w), i));
for (const [w, n] of Object.entries(WORD_VARIANTS)) SMALL.set(nfc(w), n);
const ENGLISH =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
ENGLISH.forEach((w, i) => SMALL.set(w, i));
"twenty thirty forty fifty sixty seventy eighty ninety"
  .split(" ")
  .forEach((w, i) => SMALL.set(w, (i + 2) * 10));

const list = (words: string): string[] => words.split(" ").map(nfc);
const HUNDRED = new Set(list("শত শো শ শতো hundred"));
const SCALE = new Map<string, bigint>([
  ...list("হাজার thousand k hajar").map((w) => [w, 1_000n] as const),
  ...list("লক্ষ লাখ lakh lakhs lac lacs").map((w) => [w, 100_000n] as const),
  ...list("million মিলিয়ন").map((w) => [w, 1_000_000n] as const),
  ...list("কোটি crore crores koti").map((w) => [w, 10_000_000n] as const),
  ...list("billion বিলিয়ন").map((w) => [w, 1_000_000_000n] as const),
]);
const PART = new Map([
  [nfc("সাড়ে"), make(1n, 2n)],
  [nfc("সোয়া"), make(1n, 4n)],
  [nfc("সওয়া"), make(1n, 4n)],
  [nfc("পৌনে"), make(-1n, 4n)],
]);
const MIXED = new Map([
  [nfc("দেড়"), make(3n, 2n)],
  [nfc("আড়াই"), make(5n, 2n)],
]);
const POINT = new Set(list("দশমিক পয়েন্ট point"));
/** Units, by how the word starts, since Bangla puts endings on: টাকায়, দিনের. */
const UNITS: readonly (readonly [string, FigureKind])[] = [
  ...list("টাকা taka tk bdt ৳").map((w) => [w, "money"] as const),
  ...list("% শতাংশ পার্সেন্ট percent").map((w) => [w, "percent"] as const),
  ...list("দিন day din").map((w) => [w, "day"] as const),
  ...list("মাস month mas").map((w) => [w, "month"] as const),
  ...list("বছর year bochor").map((w) => [w, "year"] as const),
  ...list("ঘণ্টা ঘন্টা hour ghonta").map((w) => [w, "hour"] as const),
  ...list("মিনিট minute").map((w) => [w, "minute"] as const),
  ...list("জিবি এমবি gb mb").map((w) => [w, "data"] as const),
];
/** Words that make a small number word a count: নয়জন is nine people, নয় alone is "not". */
const COUNTED = list("জন টি টা টির টার খানা বার গুণ people customers persons");
const unitOf = (word: string | undefined): FigureKind | undefined =>
  word === undefined
    ? undefined
    : UNITS.find(([w]) => (w.length < 3 ? word === w : word.startsWith(w)))?.[1];

const MONTHS: readonly string[] = [
  "jan|জানুয়ারি|জানুয়ারী",
  "feb|ফেব্রুয়ারি|ফেব্রুয়ারী",
  "mar|মার্চ",
  "apr|এপ্রিল",
  "may|মে",
  "jun|জুন",
  "jul|জুলাই",
  "aug|আগস্ট|অগাস্ট",
  "sep|সেপ্টেম্বর",
  "oct|অক্টোবর",
  "nov|নভেম্বর",
  "dec|ডিসেম্বর",
].map(nfc);
const MONTH_WORD = `(${MONTHS.join("|")})[a-z]*`;
const monthOf = (word: string): number => MONTHS.findIndex((m) => m.split("|").includes(word)) + 1;

type Word = { text: string; from: number; to: number };

/** Read one number that starts at word i. Null when there is none. */
function numberAt(
  words: readonly Word[],
  i: number,
): { value: Q; end: number; sure: boolean } | null {
  let total: Q = make(0n, 1n);
  let now: Q | null = null;
  let part: Q | null = null;
  let room = 1n; // what a small word may still be added to: 20 has room for 1-9, 200 for 1-99
  let last: bigint | null = null;
  let sure = false;
  let start = i; // where the number after the last scale began
  let j = i;
  for (; j < words.length; j++) {
    const { text, from } = words[j] as Word;
    // A line break or a comma ends a number.
    if (j > i && from - (words[j - 1] as Word).to > 1) break;
    const small = SMALL.get(text);
    const mixed = MIXED.get(text);
    if (/^\d/.test(text)) {
      if (now) break;
      now = add(q(text), part ?? make(0n, 1n));
      part = null;
      room = 1n;
      sure = true;
    } else if (small !== undefined) {
      if (now && !(BigInt(small) < room && small > 0)) break;
      now = add(add(now ?? make(0n, 1n), make(BigInt(small), 1n)), part ?? make(0n, 1n));
      part = null;
      room = /[a-z]/.test(text) && small >= 20 ? 10n : 1n;
    } else if (mixed) {
      if (now) break;
      now = mixed;
      room = 1n;
    } else if (PART.has(text)) {
      if (now) break;
      part = PART.get(text) as Q;
    } else if (HUNDRED.has(text)) {
      if (room === 100n) break;
      now = mul(now ?? make(1n, 1n), make(100n, 1n));
      sure ||= j > i;
      room = 100n;
    } else if (SCALE.has(text)) {
      const scale = SCALE.get(text) as bigint;
      if (last !== null && scale >= last) {
        if (now) return { value: total, end: start, sure }; // "5 lakh 20 crore" is two numbers
        if (scale === last) break;
        total = mul(total, make(scale, 1n)); // এক হাজার কোটি
      } else total = add(total, mul(now ?? make(1n, 1n), make(scale, 1n)));
      sure ||= j > i;
      last = scale;
      start = j + 1;
      now = null;
      room = 1n;
    } else if (POINT.has(text) && now) {
      let digits = "";
      let k = j + 1;
      for (; (SMALL.get(words[k]?.text ?? "") ?? 10) < 10; k++)
        digits += SMALL.get(words[k]?.text ?? "");
      if (digits === "") break;
      now = add(now, q(`0.${digits}`));
      sure = true;
      j = k - 1;
      room = 1n;
    } else if (!(text === "and" && room === 100n && SMALL.has(words[j + 1]?.text ?? ""))) break;
  }
  if (j === i || (!now && last === null)) return null;
  return { value: now ? add(total, now) : total, end: j, sure };
}

/** In full: a denominator 2^a * 5^b needs no more decimal places than it has bits. */
const plainOf = (v: Q): string => toDecimal(v, v.d.toString(2).length);

/** Words, with a number and what is glued to it kept apart: ৫০০টাকা, দুইশত, নয়জন. */
function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(
    /\d+(?:,\d{2,3})*(?:\.\d+)?|%|৳|[a-z]+|[\u0980-\u09E3\u09F0\u09F1\u09F4-\u09FF]+/g,
  )) {
    let from = m.index;
    let word = m[0];
    const push = (w: string): void => {
      out.push({ text: /^\d/.test(w) ? w.replace(/,/g, "") : w, from, to: from + w.length });
      from += w.length;
      word = word.slice(w.length);
    };
    if (/^[\u0980-\u09FF]/.test(word) && !SMALL.has(word) && !SCALE.has(word)) {
      const tails = [...HUNDRED, ...COUNTED, ...UNITS.map(([w]) => w)];
      for (let n = word.length - 1; n > 1; n--)
        if (
          SMALL.has(word.slice(0, n)) &&
          tails.some((t) => (t.length > 2 ? word.slice(n).startsWith(t) : word.slice(n) === t))
        ) {
          push(word.slice(0, n));
          break;
        }
    }
    push(word);
  }
  return out;
}

/**
 * Every figure in a text, in digits or words, Bangla or English: ৳১,২৫০, এক হাজার দুই শত পঞ্চাশ টাকা,
 * সাড়ে বারো লাখ, 12.5 lakh, ৯ শতাংশ, 25 December 2026, 10:30.
 */
export function readFigures(input: string): Figure[] {
  if (typeof input !== "string") throw new TypeError("readFigures expects a string");
  const original = nfc(input);
  let text = toEnglishDigits(original).toLowerCase();
  const out: (Figure & { from: number })[] = [];
  const take = (
    pattern: RegExp,
    read: (m: RegExpExecArray) => [string, FigureKind] | null,
  ): void => {
    for (const m of text.matchAll(pattern)) {
      const got = read(m);
      if (!got) continue;
      out.push({
        text: original.slice(m.index, m.index + m[0].length),
        value: got[0],
        kind: got[1],
        from: m.index,
      });
      text =
        text.slice(0, m.index) + "\u0000".repeat(m[0].length) + text.slice(m.index + m[0].length);
    }
  };
  const date = (y: string | undefined, month: number, d: string): [string, FigureKind] | null => {
    if (month < 1 || month > 12 || Number(d) < 1 || Number(d) > 31) return null;
    const two = (n: number): string => String(n).padStart(2, "0");
    return [`${y ? (y.length === 2 ? `20${y}` : y) : "-"}-${two(month)}-${two(Number(d))}`, "date"];
  };
  // List numbers at the start of a line say nothing.
  text = text.replace(
    /^(\s*)(\d{1,2})(?=[.)।]\s)/gm,
    (m, space: string) => space + "\u0000".repeat(m.length - space.length),
  );
  take(/(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g, (m) =>
    date(m[1], Number(m[2]), m[3] as string),
  );
  take(/(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/g, (m) =>
    Number(m[2]) > 12
      ? date(m[3], Number(m[1]), m[2] as string)
      : date(m[3], Number(m[2]), m[1] as string),
  );
  const end = "(?![\\p{L}\\p{M}])";
  take(
    new RegExp(
      `(?<!\\d)(\\d{1,2})\\s?(?:st|nd|rd|th|ই|শে|লা|রা|ঠা|এ)?\\s+(?:of\\s+)?${MONTH_WORD}${end}(?:,?\\s+(\\d{4})(?!\\d))?`,
      "gu",
    ),
    (m) => date(m[3], monthOf(m[2] as string), m[1] as string),
  );
  take(
    new RegExp(
      `(?<![\\p{L}\\p{M}])${MONTH_WORD}${end}\\s+(\\d{1,2})(?![\\d:])(?:st|nd|rd|th)?(?:,?\\s+(\\d{4})(?!\\d))?`,
      "gu",
    ),
    (m) => date(m[3], monthOf(m[1] as string), m[2] as string),
  );
  take(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g, (m) => [`${Number(m[1])}:${m[2]}`, "time"]);
  take(/(?<![\d,.])\+?\d(?:[\s-]?\d){9,}(?!\d|,\d)/g, (m) => {
    const digits = m[0].replace(/[\s-]/g, "");
    if (isValidPhone(digits)) return [parsePhone(digits).national, "id"];
    return /\s/.test(m[0]) || /^[1-9]\d*0{6}$/.test(digits)
      ? null
      : [digits.replace("+", ""), "id"];
  });

  const words = wordsOf(text);
  for (let i = 0; i < words.length;) {
    const n = numberAt(words, i);
    if (!n) {
      i++;
      continue;
    }
    const first = words[i] as Word;
    const lastWord = words[n.end - 1] as Word;
    // A unit belongs to the number only when nothing but a space or a hyphen stands between them.
    const beside = (a: Word | undefined, b: Word | undefined): boolean =>
      a !== undefined && b !== undefined && /^[ -]?$/.test(text.slice(a.to, b.from));
    const next = beside(lastWord, words[n.end]) ? words[n.end]?.text : undefined;
    const before =
      beside(words[i - 1], first) || text[first.from - 2] === "." ? words[i - 1] : undefined;
    // In "৳৫০০ দিন" the sign wins, since দিন also means "give". In "২০০ টাকায় ১৫%" the % wins.
    const sign = /^(?:৳|tk|bdt)$/.test(before?.text ?? "");
    const unit = sign
      ? "money"
      : (unitOf(next) ?? (unitOf(before?.text) === "money" ? "money" : undefined));
    const value = plainOf(n.value);
    // ৪জি is a kind of network, and "one" or নয় alone is seldom a figure.
    const network =
      /^\d$/.test(first.text) &&
      ["g", "জি"].includes(next ?? "") &&
      words[n.end]?.from === first.to;
    const counted = unit !== undefined || COUNTED.includes(next ?? "");
    if (!network && (n.sure || (counted && (value !== "1" || unit === "money"))))
      out.push({
        text: original.slice(first.from, lastWord.to),
        value,
        kind: unit ?? "number",
        from: first.from,
      });
    i = n.end;
  }
  return out
    .sort((a, b) => a.from - b.from)
    .map(({ text: t, value, kind }) => ({ text: t, value, kind }));
}

const sameDate = (a: string, b: string): boolean =>
  a === b || ((a.startsWith("--") || b.startsWith("--")) && a.slice(-5) === b.slice(-5));

/**
 * Compare the figures in an AI's answer with the text it was given. It finds a wrong amount, date,
 * percentage or number, also when one side is in Bangla words. A figure that is not in the source is
 * not always wrong, because a sum is not in the source either, but a person should look at it.
 *
 * @example
 * checkAnswer("Bill: ৳1,250", "আপনার বিল এক হাজার পাঁচশত টাকা").ok // false
 */
export function checkAnswer(source: string, answer: string): AnswerCheck {
  const known = readFigures(source);
  const figures = readFigures(answer).map((f): CheckedFigure => {
    const same = known.filter((k) =>
      f.kind === "date"
        ? k.kind === "date" && sameDate(k.value, f.value)
        : k.kind !== "date" && k.value === f.value,
    );
    if (same.some((k) => k.kind === f.kind || k.kind === "number" || f.kind === "number"))
      return { ...f, status: "found" };
    const rivals = known.filter((k) => k.kind === f.kind);
    const nearest =
      same[0] ??
      (/^[\d.-]+$/.test(f.value) && f.kind !== "date" && f.kind !== "id"
        ? closest(f, rivals)
        : rivals[0]);
    return {
      ...f,
      status: same.length > 0 ? "other-meaning" : "not-found",
      ...(nearest && { nearest }),
    };
  });
  return { ok: figures.every((f) => f.status === "found"), figures };
}

function closest(f: Figure, rivals: readonly Figure[]): Figure | undefined {
  const gap = (k: Figure): Q => {
    const d = sub(q(k.value), q(f.value));
    return d.n < 0n ? make(-d.n, d.d) : d;
  };
  return [...rivals].sort((a, b) => cmp(gap(a), gap(b)))[0];
}
