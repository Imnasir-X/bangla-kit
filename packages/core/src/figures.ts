import { toEnglishDigits } from "./digits.js";
import { monthOf } from "./internal/months.js";
import {
  COUNTED,
  MONTH_WORD,
  nfc,
  numberAt,
  plainOf,
  unitOf,
  wordsOf,
  type Word,
} from "./internal/numbers.js";
import { cmp, make, q, sub } from "./internal/rational.js";
import type { Q } from "./internal/rational.js";
import { isValidPhone, parsePhone } from "./phone.js";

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
  take(/(?<![\d,.]|(?:৳|tk|bdt)\.?\s?)\+?\d(?:[\s-]?\d){9,}(?!\d|,\d)/g, (m) => {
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
