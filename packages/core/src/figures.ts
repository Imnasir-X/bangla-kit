import { toEnglishDigits } from "./digits.js";
import { MONTH_WORD, writtenMonth } from "./internal/months.js";
import {
  COUNTED,
  list,
  nfc,
  numberAt,
  plainOf,
  SMALL,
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
  /**
   * Exact: "1250", "12.5", "2026-12-25", "--12-25" for a date with no year, "---25" for a day
   * alone, "2026-12" for a month, "10:30".
   */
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

const END = "(?![\\p{L}\\p{M}])";
/** A day in digits or in Bangla words. In English, "one may" is no date. */
const DAY = `(?<![\\p{L}\\p{M}\\d])(\\d{1,2}|${[...SMALL]
  .filter(([word, n]) => n > 0 && n < 32 && !/[a-z]/.test(word))
  .map(([word]) => word)
  .join("|")})`;
const DAY_ENDING = "(?:st|nd|rd|th|ই|শে|লা|রা|ঠা|এ|ে)?";
const DATE_WORD = "(?:তারিখ|tarikh?)[\\p{L}\\p{M}]*";
/** ২০২৭ সালের, before a date. */
const YEAR_OF = "(?:(?<!\\d)((?:19|20)\\d\\d)\\s+(?:সালের|সনের|saler)\\s+)?";
/** In "January 15 thousand taka" and "15 January 2050 taka", the number is not a part of the date. */
const NO_AMOUNT = `(?!\\d|[.,:]\\d|[\\s-]?(?:৳|%|${list(
  "টাকা taka tk bdt শত হাজার লাখ লক্ষ কোটি hundred thousand hajar lakh lac crore koti million শতাংশ পার্সেন্ট percent জিবি এমবি gb mb",
).join("|")}))`;
const YEAR = `((?:19|20)\\d\\d)${NO_AMOUNT}`;

/** What stands between the two dates of a range, or of a pair. */
const TO = `(?:[-–]|${list("থেকে হতে ও theke to and").join("|")})`;
/** The first day of ৫ থেকে ৯ জানুয়ারি, 5-9 January. */
const FIRST_DAY = new RegExp(
  `${YEAR_OF}${DAY}\\s?${DAY_ENDING}\\s*${TO}\\s*(?=${DAY}\\s?${DAY_ENDING}\\s+${MONTH_WORD}${END})`,
  "gu",
);
/** On one line, so that a dash before a list item is not a range. */
const ENDS_IN_TO = new RegExp(`\\S[^\\S\\n]*${TO}[^\\S\\n]*$`, "u");
const DAY_MONTH = new RegExp(
  `${YEAR_OF}${DAY}\\s?${DAY_ENDING}(?:\\s+(?:of\\s+)?|-)${MONTH_WORD}${END}(?:(?:,?\\s+|[-/])${YEAR}|[-/'’](\\d\\d)(?!\\d))?`,
  "gu",
);
const MONTH_DAY = new RegExp(
  `${YEAR_OF}(?<![\\p{L}\\p{M}])${MONTH_WORD}${END}(?:\\s+(?:মাসের|maser))?\\s+${DAY}(?:\\s?${DAY_ENDING}\\s*${DATE_WORD}|(?:st|nd|rd|th)?${NO_AMOUNT}${END}(?:,?\\s+${YEAR})?)`,
  "gu",
);
const MONTH_YEAR = new RegExp(
  `(?<![\\p{L}\\p{M}])${MONTH_WORD}${END}(?:\\s+(?:মাস|mas))?,?\\s+${YEAR}`,
  "gu",
);
const YEAR_MONTH = new RegExp(`${YEAR_OF.slice(3, -2)}${MONTH_WORD}${END}`, "gu");
const DAY_ALONE = new RegExp(
  `${DAY}\\s?${DAY_ENDING}\\s*${DATE_WORD}|\\b(?:by|on|before|until|till|after|from)\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)${END}`,
  "gu",
);

/** In "28 December to 3 January 2027" one date has the year for both: the first is in 2026. */
function shareYear(first: Figure, second: Figure): void {
  const [a, b] = [first, second].map((f) => /^(\d{4}|-)-(\d\d-\d\d)$/.exec(f.value));
  if (!a || !b) return;
  const over = (a[2] as string) > (b[2] as string) ? 1 : 0;
  if (a[1] === "-" && b[1] !== "-") first.value = `${Number(b[1]) - over}-${a[2]}`;
  if (b[1] === "-" && a[1] !== "-") second.value = `${Number(a[1]) + over}-${b[2]}`;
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
  const two = (n: number): string => String(n).padStart(2, "0");
  const date = (y: string | undefined, month: number, d: string): [string, FigureKind] | null => {
    const day = SMALL.get(d) ?? Number(d);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return [`${y ? (y.length === 2 ? `20${y}` : y) : "-"}-${two(month)}-${two(day)}`, "date"];
  };
  // List numbers at the start of a line say nothing.
  text = text.replace(
    /^([^\S\n]*)(\d{1,2})(?=[.)।]\s)/gm,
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
  const named = (word: string | undefined): number => writtenMonth(word as string);
  take(FIRST_DAY, (m) => date(m[1], named(m[4]), m[2] as string));
  take(DAY_MONTH, (m) => date(m[1] ?? m[4] ?? m[5], named(m[3]), m[2] as string));
  take(MONTH_DAY, (m) => date(m[1] ?? m[4], named(m[2]), m[3] as string));
  take(MONTH_YEAR, (m) => [`${m[2]}-${two(named(m[1]))}`, "date"]);
  take(YEAR_MONTH, (m) => [`${m[1]}-${two(named(m[2]))}`, "date"]);
  take(DAY_ALONE, (m) => {
    const day = SMALL.get(m[1] ?? "") ?? Number(m[1] ?? m[2]);
    return day < 1 || day > 31 ? null : [`---${two(day)}`, "date"];
  });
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
  out.sort((a, b) => a.from - b.from);
  out.forEach((b, i) => {
    const a = out[i - 1];
    if (a && ENDS_IN_TO.test(original.slice(a.from, b.from))) shareYear(a, b);
  });
  return out.map(({ text: t, value, kind }) => ({ text: t, value, kind }));
}

/** Year, month and day of "2026-12-25", "--12-25", "---25" or "2026-12", each "" when it is not there. */
const partsOf = (value: string): string[] => value.replace(/^-/, "").split("-").concat("");

/** Whether the source has every part of a date in the answer. It may leave out the year. */
function dateIn(known: Figure, answer: Figure): boolean {
  if (answer.kind !== "date") {
    // "২০২৭ সালের বিল" when the source has a day in 2027, and "15" when it has ১৫ তারিখ.
    if (answer.kind !== "number") return false;
    return known.value.startsWith(`${answer.value}-`) || isDay(known, answer);
  }
  if (known.kind !== "date") return known.kind === "number" && isDay(answer, known);
  const has = partsOf(known.value);
  return partsOf(answer.value).every((p, i) => p === "" || p === has[i] || (i === 0 && !has[0]));
}

const isDay = (date: Figure, number: Figure): boolean =>
  date.value === `---${number.value.padStart(2, "0")}`;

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
      f.kind === "date" || k.kind === "date" ? dateIn(k, f) : k.value === f.value,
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
