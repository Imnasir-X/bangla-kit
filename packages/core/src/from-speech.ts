import { WEEKDAYS } from "./data.js";
import { toBanglaDigits, toEnglishDigits } from "./digits.js";
import { formatLakh } from "./format.js";
import { fromBanglaDate, MONTH_INDEX } from "./gregorian.js";
import { MONTHS } from "./internal/months.js";
import {
  COUNTED,
  HUNDRED,
  list,
  MIXED,
  nfc,
  numberAt,
  PART,
  plainOf,
  SCALE,
  SMALL,
  unitOf,
  wordsOf,
  type Word,
} from "./internal/numbers.js";
import { add, cmp, make, mul, type Q } from "./internal/rational.js";
import { isValidPhone, parsePhone } from "./phone.js";
import { toLocalParts, type DateTimeInput } from "./time.js";

export type SpeechKind =
  "money" | "phone" | "date" | "time" | "percent" | "year" | "code" | "number";

export interface SpokenValue {
  kind: SpeechKind;
  /** What was said: "দেড় হাজার টাকা". */
  said: string;
  /**
   * Exact. money "1500" in taka, phone "01712345678", date "2026-12-27", time "16:00" (24-hour),
   * percent "15", year "2026", code "4321", number "3".
   */
  value: string;
  /** The other end of a range: চার পাঁচ হাজার টাকা is 4000 to 5000. */
  to?: string;
  /** False when the words can mean something else. Ask the person before you use it. */
  sure: boolean;
  /** What else it could be, when known: কাল is tomorrow or yesterday. */
  others: string[];
}

export interface SpeechResult {
  /** The text with digits: "রহিমকে ১,৫০০ টাকা পাঠাও". */
  text: string;
  values: SpokenValue[];
}

export interface FromSpeechOptions {
  /** The day আজ and আগামী রবিবার are counted from. Default today in Bangladesh. */
  today?: DateTimeInput;
  /** Digits in `text`. Default bn. */
  digits?: "bn" | "en";
}

type Edit = { from: number; to: number; text: string };
type Reading = Omit<SpokenValue, "said"> & { end: number; edits: Edit[]; start?: number };

type YearSaid = { year: number; end: number; edits: Edit[] };

const DAY_MS = 86_400_000;
const two = (n: number | string): string => String(n).padStart(2, "0");
const set = (words: string): Set<string> => new Set(list(words));

/**
 * How a recogniser often writes দেড়, আড়াই, সাড়ে and পৌনে. The number after one of them is not read as
 * sure: দের হাজার is 1,500 for most people, and not 1,000. As a share of the unit that follows.
 */
const MISHEARD_PART = new Map<string, readonly [whole: boolean, part: Q]>([
  ...list("দের দ্যাড় দেইড় দেঢ়").map((w) => [w, [true, make(3n, 2n)]] as const),
  ...list("আরাই আড়ায় আরায়").map((w) => [w, [true, make(5n, 2n)]] as const),
  ...list("সারে সাড়ি সাইড়ে শাড়ে ছাড়ে হাড়ে হারে").map(
    (w) => [w, [false, make(1n, 2n)]] as const,
  ),
  ...list("পুনে পনে পোনে ফৌনে").map((w) => [w, [false, make(-1n, 4n)]] as const),
]);
/** And how it writes 1 to 9 before শো, glued to it: সাত হাজার আষ্টশো. */
const MISHEARD_HUNDREDS = new Map<string, number>([
  ...list("পাচ পাঁস ফাচ ফাঁচ").map((w) => [w, 5] as const),
  ...list("ছ ছয় ছৈ").map((w) => [w, 6] as const),
  ...list("সাথ হাত").map((w) => [w, 7] as const),
  ...list("আষ্ট আস্ট আঠ আশট").map((w) => [w, 8] as const),
  ...list("ন নই নৈ").map((w) => [w, 9] as const),
]);

const DIGIT_WORDS = new Map<string, string>([
  ...list("জিরো ওয়ান টু থ্রি ফোর ফাইভ সিক্স সেভেন এইট নাইন").map(
    (w, i) => [w, String(i)] as const,
  ),
  [nfc("ওয়ান"), "1"],
  ["oh", "0"],
]);
const TIMES = new Map([
  ...list("ডাবল ডবল double").map((w) => [w, 2] as const),
  ...list("ট্রিপল ত্রিপল triple").map((w) => [w, 3] as const),
]);
const PLUS = set("প্লাস plus");
const CODE = set("কোড ওটিপি পিন code otp pin অ্যাকাউন্ট একাউন্ট account এনআইডি nid");
const CODE_FILLER = set("নম্বর নাম্বার নং নম্বরটা কোড number no হলো হল হচ্ছে is ta");
/** After a number these make it a name, not an amount: দুই নম্বর গেট, পাঁচ তলা. */
const LABEL = set("নম্বর নাম্বার নং তলা তলায় তলার");

const PERIODS: readonly (readonly [string, (h: number) => number | null])[] = [
  ["ভোর", (h) => (h >= 3 && h <= 6 ? h : null)],
  ["সকাল", (h) => (h >= 4 && h <= 11 ? h : null)],
  ["দুপুর", (h) => (h === 11 || h === 12 ? h : h <= 3 ? h + 12 : null)],
  ["বিকাল", (h) => (h >= 2 && h <= 6 ? h + 12 : null)],
  ["বিকেল", (h) => (h >= 2 && h <= 6 ? h + 12 : null)],
  ["সন্ধ্যা", (h) => (h >= 5 && h <= 8 ? h + 12 : null)],
  ["সন্ধ্যে", (h) => (h >= 5 && h <= 8 ? h + 12 : null)],
  ["রাত", (h) => (h === 12 ? 0 : h >= 7 ? h + 12 : h <= 5 ? h : null)],
  ["am", (h) => h % 12],
  ["এএম", (h) => h % 12],
  ["pm", (h) => (h % 12) + 12],
  ["পিএম", (h) => (h % 12) + 12],
];
const PERIOD_END = ["", ...list("ে ের য় র বেলা বেলায়")];
const periodOf = (word: string | undefined): ((h: number) => number | null) | undefined =>
  word === undefined
    ? undefined
    : PERIODS.find(([p]) => word.startsWith(p) && PERIOD_END.includes(word.slice(p.length)))?.[1];
const ABOUT = nfc("েক");
const NIGHT = nfc("রাত");
const OCLOCK = set("টা টায় টার টাতে টাও টে টের");
/** Said after a time that has no সকাল or বিকাল: দশটা বাজে, পাঁচটার মধ্যে. */
const TIME_AFTER = set("বাজে বাজেই পর্যন্ত থেকে দিকে মধ্যে সময় সময়ে নাগাদ");
const TO_THE_HOUR = set("বাজতে");
const PAST_THE_HOUR = set("বেজে");

const FIRST_DAYS = new Map([
  ...list("পয়লা পহেলা পয়লা ১লা").map((w) => [w, 1] as const),
  [nfc("দোসরা"), 2],
  [nfc("তেসরা"), 3],
  [nfc("চৌঠা"), 4],
]);
const ORDINAL_DAYS = new Map<string, number>(FIRST_DAYS);
for (const [w, n] of SMALL) {
  if (n >= 5 && n <= 18) ORDINAL_DAYS.set(w + nfc("ই"), n);
  if (n >= 19 && n <= 31) ORDINAL_DAYS.set(w + "ে", n);
}
const DAY_ENDINGS = set("ই শে লা রা ঠা এ st nd rd th");
const MONTH_ENDINGS = ["", ...list("ে ের র য়ের য়ে তে এর এ")];
const DAY_OF_MONTH = set("তারিখ তারিখে তারিখের তারিখেই");
const YEAR_WORD = set("সাল সালে সালের সালেই সনে সনের খ্রিস্টাব্দ খ্রিস্টাব্দে বঙ্গাব্দ বঙ্গাব্দের");
const NEXT = set("আগামী সামনের আসছে next");
const LAST = set("গত গেল last");
const THIS = set("এই চলতি এ this");
const EVERY = set("প্রতি প্রত্যেক every");
const AFTER = set("পর পরে পরের after later");
const BEFORE = set("আগে আগের ago");
const MONTH_UNIT = set("মাস মাসে মাসের");
const strip = (w: string, ends: readonly string[]): string => {
  const end = ends.find((e) => w.endsWith(e) && w.length > e.length);
  return end === undefined ? w : w.slice(0, -end.length);
};
const DAY_WORDS = new Map<string, number[]>([
  ...list("আজ আজকে আজকের আজকেই আজই today").map((w) => [w, [0]] as [string, number[]]),
  ...list("আগামীকাল আগামিকাল আগামীকালকে আগামীকালকের tomorrow").map(
    (w) => [w, [1]] as [string, number[]],
  ),
  ...list("গতকাল গতকালকে গতকালের গতকালকের yesterday").map((w) => [w, [-1]] as [string, number[]]),
  // Bangla has one word for tomorrow and yesterday.
  ...list("কাল কালকে কালকের কালকেই").map((w) => [w, [1, -1]] as [string, number[]]),
  ...list("পরশু পরশুদিন পরশুর").map((w) => [w, [2, -2]] as [string, number[]]),
]);
const WEEKDAY_NAMES: readonly (readonly string[])[] = [
  [WEEKDAYS[0] as string, "রোববার", "sunday"],
  [WEEKDAYS[1] as string, "monday"],
  [WEEKDAYS[2] as string, "tuesday"],
  [WEEKDAYS[3] as string, "wednesday"],
  [WEEKDAYS[4] as string, "বৃহস্পতি", "thursday"],
  [WEEKDAYS[5] as string, "জুমাবার", "friday"],
  [WEEKDAYS[6] as string, "saturday"],
].map((names) => names.map(nfc));
const weekdayOf = (word: string | undefined): number =>
  word === undefined
    ? -1
    : WEEKDAY_NAMES.findIndex((names) =>
        names.some(
          (n) => word.startsWith(n) && ["", "ে", "ের", "েই"].includes(word.slice(n.length)),
        ),
      );

/** 1 to 12, and whether it is a month of the Bangla calendar. */
function monthAt(word: string | undefined): { month: number; bangla: boolean } | null {
  if (word === undefined) return null;
  if (/^[a-z]/.test(word)) {
    const i = MONTHS.findIndex((m) => word.startsWith(m.slice(0, 3)) && word.length > 2);
    return i < 0 ? null : { month: i + 1, bangla: false };
  }
  const has = (name: string): boolean =>
    word.startsWith(name) &&
    MONTH_ENDINGS.includes(word.slice(name.length)) &&
    // দুই মেয়ে is two daughters, not 2 May.
    !(name.length < 3 && word.length > 3);
  const i = MONTHS.findIndex((m) => m.split("|").some((name) => !/[a-z]/.test(name) && has(name)));
  if (i >= 0) return { month: i + 1, bangla: false };
  for (const [name, month] of MONTH_INDEX) if (has(nfc(name))) return { month, bangla: true };
  return null;
}

class Reader {
  readonly words: readonly Word[];
  private readonly todayMs: number;
  /** Words before this one already belong to a value. */
  used = 0;

  constructor(
    private readonly text: string,
    today: DateTimeInput,
  ) {
    this.words = wordsOf(text);
    const { year, month, day } = toLocalParts(today, 6);
    this.todayMs = Date.UTC(year, month - 1, day);
  }

  word(i: number): string | undefined {
    return this.words[i]?.text;
  }

  /** What stands between two words, or null at an end. */
  private gap(i: number): string | null {
    const a = this.words[i];
    const b = this.words[i + 1];
    return a && b ? this.text.slice(a.to, b.from) : null;
  }

  private near(i: number): boolean {
    return /^[\s,-]{0,3}$/.test(this.gap(i) ?? "x");
  }

  /** The next word, when only a space stands before it. */
  private after(end: number): string | undefined {
    return /^[ -]?$/.test(this.gap(end - 1) ?? "x") ? this.word(end) : undefined;
  }

  private edit(i: number, end: number, text: string): Edit[] {
    const from = (this.words[i] as Word).from;
    const to = (this.words[end - 1] as Word).to;
    return [{ from, to, text }];
  }

  private isNumberWord(i: number): boolean {
    const w = this.word(i);
    return w !== undefined && (SMALL.has(w) || MIXED.has(w) || PART.has(w) || /^\d/.test(w));
  }

  /** A phone number or a code, said one digit at a time or in pairs. */
  digits(i: number): Reading | null {
    let j = i;
    const chunks: { digits: string; end: number; word: boolean; one: boolean }[] = [];
    if (PLUS.has(this.word(j) ?? "")) j++;
    // Nobody says a code of more than 64 parts, and a long list must not take minutes.
    for (; j < this.words.length && chunks.length < 64; j++) {
      if (j > i && !this.near(j - 1)) break;
      const w = this.word(j) as string;
      const times = TIMES.get(w);
      const at = times ? j + 1 : j;
      const next = this.word(at) ?? "";
      const small = DIGIT_WORDS.get(next) ?? (SMALL.has(next) ? String(SMALL.get(next)) : null);
      const digits = small ?? (/^\d+$/.test(next) ? next : null);
      if (digits === null || (times && digits.length > 1)) break;
      j = at;
      chunks.push({
        digits: digits.repeat(times ?? 1),
        end: j + 1,
        word: small !== null,
        one: digits.length === 1,
      });
    }
    // পাঁচ in "… আট পাঁচশ টাকা" belongs to the amount.
    const lastEnd = chunks.at(-1)?.end ?? 0;
    const follows = this.after(lastEnd) ?? "";
    if (HUNDRED.has(follows) || SCALE.has(follows) || unitOf(follows)) chunks.pop();
    if (/^(?:৳|tk|bdt)$/.test(this.word(i - 1) ?? "")) return null;
    for (let n = chunks.length; n > 0; n--) {
      const digits = chunks
        .slice(0, n)
        .map((c) => c.digits)
        .join("");
      if (digits.length > 15 || !isValidPhone(digits)) continue; // 00880 and ten digits
      const end = (chunks[n - 1] as { end: number }).end;
      const { national } = parsePhone(digits);
      return {
        kind: "phone",
        value: national,
        sure: true,
        others: [],
        end,
        edits: this.edit(i, end, national),
      };
    }
    const code = chunks.map((c) => c.digits).join("");
    const end = chunks.at(-1)?.end ?? i;
    const named = this.codeBefore(i);
    // দুই, তিন, চার, পাঁচ is a list.
    const list = !named && /,/.test(this.gap(i) ?? "");
    const spoken = chunks.length > 0 && !list && chunks.every((c) => c.word && c.one);
    if (
      (spoken && code.length >= 4) ||
      (named && code.length >= 3 && (spoken || chunks.length === 1))
    )
      return {
        kind: "code",
        value: code,
        sure: true,
        others: [],
        end,
        edits: this.edit(i, end, code),
      };
    return null;
  }

  private codeBefore(i: number): boolean {
    let j = i - 1;
    for (
      let n = 0;
      n < 3 && CODE_FILLER.has(this.word(j) ?? "") && !CODE.has(this.word(j) ?? "");
      n++
    )
      j--;
    return CODE.has(this.word(j) ?? "");
  }

  private iso(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
  }

  /** Null when there is no such day, such as 31 April. */
  private dayMs(year: number, month: number, day: number): number | null {
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.getUTCMonth() === (((month - 1) % 12) + 12) % 12 && day > 0 ? d.getTime() : null;
  }

  private date(
    end: number,
    ms: number,
    sure: boolean,
    others: (number | null)[],
    edits: Edit[],
  ): Reading {
    return {
      kind: "date",
      value: this.iso(ms),
      sure,
      others: others.filter((o) => o !== null).map((o) => this.iso(o)),
      end,
      edits,
    };
  }

  /** A day of the month: ষোলোই, ১৬ই, ১৬. Only a date when a month or তারিখ stands beside it. */
  private dayNumber(i: number): { day: number; end: number; edits: Edit[] } | null {
    const w = this.word(i) ?? "";
    const day = ORDINAL_DAYS.get(w) ?? SMALL.get(w) ?? (/^\d{1,2}$/.test(w) ? Number(w) : 0);
    if (day < 1 || day > 31) return null;
    const written = this.edit(i, i + 1, String(day));
    if (/^\d/.test(w) && this.gap(i) === "" && DAY_ENDINGS.has(this.word(i + 1) ?? ""))
      return { day, end: i + 2, edits: this.edit(i, i + 2, String(day)) };
    return { day, end: i + 1, edits: written };
  }

  private yearAt(i: number, named = false): YearSaid | null {
    if (!named && !this.near(i - 1)) return null;
    const n = this.isNumberWord(i) ? numberAt(this.words, i) : null;
    if (!n || n.value.d !== 1n || n.value.n < 1000n || n.value.n > 2999n) return null;
    const next = this.after(n.end);
    if (unitOf(next) || COUNTED.includes(next ?? "")) return null;
    if (named && !YEAR_WORD.has(next ?? "")) return null;
    const end = YEAR_WORD.has(next ?? "") ? n.end + 1 : n.end;
    return { year: Number(n.value.n), end, edits: this.edit(i, n.end, String(n.value.n)) };
  }

  /** With no year said, the next such day, and last year's as the other choice. */
  private inMonth(
    d: { day: number; edits: Edit[] },
    m: { month: number; bangla: boolean },
    end: number,
    year: YearSaid | null,
  ): Reading | null {
    const thisYear = new Date(this.todayMs).getUTCFullYear();
    const at = (y: number): number | null => {
      if (!m.bangla) return this.dayMs(y, m.month, d.day);
      try {
        return Date.parse(fromBanglaDate({ year: y, month: m.month, day: d.day }).iso);
      } catch {
        return null;
      }
    };
    const edits = [...d.edits, ...(year?.edits ?? [])];
    if (year) {
      const ms = at(year.year);
      return ms === null ? null : this.date(Math.max(end, year.end), ms, true, [], edits);
    }
    const base = m.bangla ? thisYear - 594 : thisYear;
    // 29 February can be up to eight years away.
    const all = [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8]
      .map((k) => at(base + k))
      .filter((ms) => ms !== null);
    const next = all.find((ms) => ms >= this.todayMs);
    if (next === undefined) return null;
    return this.date(end, next, false, [all[all.indexOf(next) - 1] ?? null], edits);
  }

  /** জানুয়ারির দশ তারিখ */
  private monthAndDay(i: number, year: YearSaid | null): Reading | null {
    const month = monthAt(this.word(i));
    if (!month) return null;
    const at = MONTH_UNIT.has(this.word(i + 1) ?? "") ? i + 2 : i + 1;
    const d = this.near(at - 1) ? this.dayNumber(at) : null;
    return d && DAY_OF_MONTH.has(this.word(d.end) ?? "")
      ? this.inMonth(d, month, d.end + 1, year)
      : null;
  }

  /** ষোলোই ডিসেম্বর, with or without a year after it. */
  private dayAndMonth(i: number, year: YearSaid | null): Reading | null {
    const d = this.dayNumber(i);
    const m = d && this.near(d.end - 1) ? monthAt(this.word(d.end)) : null;
    if (!d || !m) return null;
    const end = MONTH_UNIT.has(this.word(d.end + 1) ?? "") ? d.end + 2 : d.end + 1;
    return this.inMonth(d, m, end, year ?? this.yearAt(end));
  }

  dates(i: number): Reading | null {
    const w = this.word(i) as string;
    if (EVERY.has(this.word(i - 1) ?? "")) return null;
    const today = this.todayMs;

    const rel = DAY_WORDS.get(w);
    if (rel) {
      const before = this.word(i - 1) ?? "";
      const way = NEXT.has(before) ? 1 : LAST.has(before) ? -1 : 0;
      const days = way && rel.length > 1 ? rel.filter((n) => n * way > 0) : rel;
      const [first = 0, ...others] = days;
      const start = way && rel.length > 1 ? i - 1 : i;
      return {
        ...this.date(
          i + 1,
          today + first * DAY_MS,
          others.length === 0,
          others.map((n) => today + n * DAY_MS),
          [],
        ),
        start,
      };
    }

    const weekday = weekdayOf(w);
    if (weekday >= 0) {
      const before = this.word(i - 1) ?? "";
      const ahead = (weekday - new Date(today).getUTCDay() + 7) % 7;
      if (LAST.has(before))
        return { ...this.date(i + 1, today + (ahead - 7) * DAY_MS, true, [], []), start: i - 1 };
      if (NEXT.has(before))
        return { ...this.date(i + 1, today + (ahead || 7) * DAY_MS, true, [], []), start: i - 1 };
      const said = THIS.has(before);
      return {
        ...this.date(
          i + 1,
          today + ahead * DAY_MS,
          said && ahead > 0,
          said && ahead > 0 ? [] : [today + (ahead - 7) * DAY_MS],
          [],
        ),
        start: said ? i - 1 : i,
      };
    }

    // দুই হাজার ছাব্বিশ সালের ষোলোই ডিসেম্বর
    const year = this.isNumberWord(i) ? this.yearAt(i, true) : null;
    if (year) return this.dayAndMonth(year.end, year) ?? this.monthAndDay(year.end, year);

    // জানুয়ারির দশ তারিখ, আগামী মাসের পাঁচ তারিখ
    const named = this.monthAndDay(i, null) ?? this.dayAndMonth(i, null);
    if (named) return named;
    const shift = NEXT.has(w) ? 1 : LAST.has(w) ? -1 : THIS.has(w) ? 0 : null;
    if (shift !== null && MONTH_UNIT.has(this.word(i + 1) ?? "")) {
      const d = this.dayNumber(i + 2);
      if (!d || !DAY_OF_MONTH.has(this.word(d.end) ?? "")) return null;
      const t = new Date(today);
      const ms = this.dayMs(t.getUTCFullYear(), t.getUTCMonth() + 1 + shift, d.day);
      return ms === null ? null : this.date(d.end + 1, ms, true, [], d.edits);
    }

    const d = this.dayNumber(i);
    if (d) {
      if (DAY_OF_MONTH.has(this.word(d.end) ?? "")) {
        // গত মাসের একত্রিশ তারিখ, in a month with 30 days.
        if (MONTH_UNIT.has(this.word(i - 1) ?? "")) return null;
        const t = new Date(today);
        const at = (k: number): number | null =>
          this.dayMs(t.getUTCFullYear(), t.getUTCMonth() + 1 + k, d.day);
        const all = [-2, -1, 0, 1, 2].map(at).filter((ms) => ms !== null);
        const next = all.find((ms) => ms >= today) as number;
        return this.date(d.end + 1, next, false, [all[all.indexOf(next) - 1] ?? null], d.edits);
      }
    }

    // তিন দিন পরে, দুই সপ্তাহ আগে
    const n = this.isNumberWord(i) ? numberAt(this.words, i) : null;
    if (n && n.value.d === 1n && n.value.n < 1000n) {
      const unit = this.after(n.end) ?? "";
      const way = this.word(n.end + 1) ?? "";
      const sign = AFTER.has(way) ? 1 : BEFORE.has(way) ? -1 : 0;
      const count = Number(n.value.n) * sign;
      const edits = this.edit(i, n.end, String(n.value.n));
      const end = n.end + 2;
      if (sign === 0) return null;
      const bare = strip(unit, list("ের ে"));
      if (bare === nfc("দিন")) return this.date(end, today + count * DAY_MS, true, [], edits);
      if (bare === nfc("সপ্তাহ"))
        return this.date(end, today + count * 7 * DAY_MS, true, [], edits);
      if (bare === nfc("মাস") || bare === nfc("বছর")) {
        const t = new Date(today);
        const months = t.getUTCMonth() + 1 + count * (bare === nfc("বছর") ? 12 : 1);
        // A month after 31 January is the last day of February.
        for (let day = t.getUTCDate(); ; day--) {
          const ms = this.dayMs(t.getUTCFullYear(), months, day);
          if (ms !== null) return this.date(end, ms, true, [], edits);
        }
      }
    }
    return null;
  }

  time(i: number): Reading | null {
    let j = i;
    let period = periodOf(this.word(j));
    if (period && !/^[ap]m$/.test(this.word(j) as string)) j++;
    else period = undefined;
    if (j > i && !this.near(j - 1)) return null;
    const part = PART.get(this.word(j) ?? "");
    if (part) j++;
    const w = this.word(j) ?? "";
    const mixed = MIXED.get(w);
    const hour = SMALL.get(w) ?? (/^\d{1,2}$/.test(w) ? Number(w) : undefined);
    let at: Q;
    if (mixed && !part) at = mixed;
    else if (hour !== undefined && hour <= 24)
      at = add(make(BigInt(hour), 1n), part ?? make(0n, 1n));
    else return null;
    const hourWord = j;
    j++;
    const edits: Edit[] = mixed ? [] : this.edit(hourWord, j, String(hour));

    // 4:30
    const colon = this.gap(hourWord) === ":" && /^[0-5]\d$/.test(this.word(j) ?? "");
    if (colon) {
      at = add(at, make(BigInt(this.word(j) as string), 60n));
      edits.length = 0;
      j++;
    }
    const oclock = /^ ?$/.test(this.gap(j - 1) ?? "x") && OCLOCK.has(this.word(j) ?? "");
    const ending = oclock ? (this.word(j) as string) : "";
    if (oclock) j++;
    if (!oclock && !colon) return null;
    let certain = colon || ending === nfc("টায়");

    // চারটা দশ মিনিট, দশটা বেজে পাঁচ, চারটা বাজতে দশ মিনিট
    if (oclock && !colon) {
      const to = TO_THE_HOUR.has(this.word(j) ?? "");
      const past = PAST_THE_HOUR.has(this.word(j) ?? "");
      const m = to || past ? j + 1 : j;
      const heard = this.word(m) ?? "";
      // নয়টা বিশে is at twenty past nine.
      const at20 = !SMALL.has(heard) && SMALL.has(heard.slice(0, -1)) && heard.endsWith("ে");
      const mw = at20 ? heard.slice(0, -1) : heard;
      const minutes = this.near(m - 1)
        ? (SMALL.get(mw) ?? (/^\d{1,2}$/.test(mw) ? Number(mw) : 0))
        : 0;
      const next = this.after(m + 1);
      const isMinute = unitOf(next) === "minute";
      const free =
        next === undefined ||
        !(unitOf(next) || COUNTED.includes(next) || SCALE.has(next) || HUNDRED.has(next));
      if (
        minutes > 0 &&
        minutes < 60 &&
        (isMinute || to || past || at20 || (period && free && mw !== nfc("এক")))
      ) {
        at = add(at, make(BigInt(to ? -minutes : minutes), 60n));
        edits.push(...this.edit(m, m + 1, String(minutes)));
        j = isMinute ? m + 2 : m + 1;
        certain = true;
      }
    }
    if (!period && this.after(j) !== undefined) {
      const later = /^(?:[ap]m|এএম|পিএম)$/.test(this.word(j) as string)
        ? periodOf(this.word(j))
        : undefined;
      if (later) {
        period = later;
        j++;
      }
    }
    if (!period && !certain && !TIME_AFTER.has(this.after(j) ?? "")) return null;
    const total = Number((at.n * 60n) / at.d);
    const h = Math.floor(total / 60);
    const minute = total % 60;
    const clock = (x: number): string => `${two(x % 24)}:${two(minute)}`;
    const done = (value: string, sure: boolean, others: string[]): Reading => ({
      kind: "time",
      value,
      sure,
      others,
      end: j,
      edits,
    });
    if (h > 24) return null;
    if (h > 12 || hour === 0) return done(clock(h), true, []);
    // পৌনে একটা is 12:45, which belongs with one o'clock.
    const h12 = h === 0 ? 12 : h;
    const said = period?.(h12);
    if (typeof said === "number") return done(clock(said), true, []);
    // Nobody said সকাল or রাত, or it does not fit. Most appointments are from 7 to 6.
    const day = h12 >= 7 && h12 < 12 ? h12 : (h12 % 12) + 12;
    return done(clock(day), false, [clock(day + 12)]);
  }

  /** দুই তিন দিন, চার পাঁচ হাজার টাকা, একশো দেড়শো. */
  range(i: number): Reading | null {
    if (!this.isNumberWord(i) || /^\d/.test(this.word(i) as string)) return null;
    let end = i + 1;
    let low: Q | null = MIXED.get(this.word(i) as string) ?? null;
    const small = SMALL.get(this.word(i) as string);
    if (small !== undefined) low = make(BigInt(small), 1n);
    if (!low) return null;
    const hundred = HUNDRED.has(this.word(end) ?? "");
    if (hundred) end++;
    if (!/^[ -]$/.test(this.gap(end - 1) ?? "") || !this.isNumberWord(end)) return null;
    const b = numberAt(this.words, end);
    if (!b || /^\d/.test(this.word(end) as string)) return null;
    let times = make(1n, 1n);
    let scaled = false;
    for (let j = end; j < b.end; j++) {
      const w = this.word(j) as string;
      const scale = HUNDRED.has(w) ? 100n : SCALE.get(w);
      if (scale) {
        times = mul(times, make(scale, 1n));
        scaled = true;
      }
    }
    if (hundred && !scaled) return null; // একশো পাঁচ is 105
    const a = mul(low, hundred ? make(100n, 1n) : times);
    if (cmp(a, b.value) >= 0 || cmp(b.value, mul(a, make(3n, 1n))) > 0) return null;
    const unit = unitOf(this.after(b.end));
    if (!scaled && !unit && !COUNTED.includes(this.after(b.end) ?? "")) return null;
    const low1 = plainOf(a);
    const high = plainOf(b.value);
    return {
      kind: unit === "money" || unit === "percent" ? unit : "number",
      value: low1,
      to: high,
      sure: true,
      others: [],
      end: unit ? b.end + 1 : b.end,
      edits: this.edit(
        i,
        b.end,
        `${formatLakh(low1, { digits: "en" })}-${formatLakh(high, { digits: "en" })}`,
      ),
    };
  }

  /** হাজার পাঁচেক, জন দশেক: about that many. */
  private about(i: number): Reading | null {
    const size = (w: string): number | undefined =>
      w.endsWith(ABOUT) ? SMALL.get(w.slice(0, -ABOUT.length)) : undefined;
    const w = this.word(i) ?? "";
    const alone = size(w);
    const n = alone ?? size(this.after(i + 1) ?? "");
    const scale = alone
      ? 1n
      : HUNDRED.has(w)
        ? 100n
        : (SCALE.get(w) ?? (w === nfc("জন") ? 1n : 0n));
    if (!n || !scale) return null;
    const end = alone ? i + 1 : i + 2;
    const unit = unitOf(this.after(end));
    return {
      kind: unit === "money" || unit === "percent" ? unit : "number",
      value: String(BigInt(n) * scale),
      sure: false,
      others: [],
      end: unit ? end + 1 : end,
      edits: [],
    };
  }

  number(i: number): Reading | null {
    const about = this.about(i);
    if (about) return about;
    const n = numberAt(this.words, i);
    if (!n) return null;
    const next = this.after(n.end);
    const before = this.gap(i - 1)?.match(/^ ?$/) ? this.word(i - 1) : undefined;
    const value = plainOf(n.value);
    const first = this.word(i) as string;
    const digits = /^\d/.test(first) && n.end === i + 1;
    const write = (text: string): Edit[] => (digits ? [] : this.edit(i, n.end, text));

    if (YEAR_WORD.has(next ?? "") && n.value.d === 1n && value.length === 4)
      return { kind: "year", value, sure: true, others: [], end: n.end + 1, edits: write(value) };
    if (LABEL.has(next ?? "")) return null;
    // ৪জি is a kind of network.
    if (/^\d$/.test(first) && this.gap(i) === "" && ["g", nfc("জি")].includes(next ?? ""))
      return null;

    // আড়াই ঘণ্টা reads better than 2.5 ঘণ্টা.
    const half =
      n.value.d !== 1n &&
      this.words.slice(i, n.end).some((w) => MIXED.has(w.text) || PART.has(w.text));
    const written = half ? [] : write(formatLakh(value, { digits: "en" }));
    const poisha = (word: string | undefined): boolean => word?.startsWith(nfc("পয়সা")) ?? false;
    if (poisha(next))
      return n.value.d === 1n && n.value.n < 100n
        ? {
            kind: "money",
            value: `0.${two(value)}`,
            sure: true,
            others: [],
            end: n.end + 1,
            edits: written,
          }
        : null;

    let unit = unitOf(next);
    if (/^(?:৳|tk|bdt)$/.test(before ?? "")) unit = "money";
    // টাকা পাঁচশো, when that টাকা does not belong to a number before it.
    const taka = !unit && before === nfc("টাকা") && i - 1 >= this.used;
    if (taka) unit = "money";
    if (before === nfc("শতকরা")) unit = "percent";
    // শতাংশ is also a unit of land.
    if (unit === "percent" && this.word(n.end + 1)?.startsWith(nfc("জমি"))) unit = undefined;
    const counted = unit !== undefined || COUNTED.includes(next ?? "");
    if (!n.sure && !(counted && (value !== "1" || unit === "money"))) return null;

    let end = unitOf(next) ? n.end + 1 : n.end;
    if (unit === "money") {
      let k = end;
      if (["এবং", "ও"].includes(this.after(k) ?? "")) k++;
      const p = this.isNumberWord(k) && this.near(k - 1) ? numberAt(this.words, k) : null;
      if (
        p &&
        poisha(this.after(p.end)) &&
        p.value.d === 1n &&
        p.value.n < 100n &&
        n.value.d === 1n
      ) {
        end = p.end + 1;
        return {
          kind: "money",
          value: `${value}.${two(p.value.n.toString())}`,
          sure: true,
          others: [],
          end,
          edits: [...written, ...this.edit(k, p.end, p.value.n.toString())],
        };
      }
    }
    // এক লাখ বিশ is 1,00,020, but people also say it for 1,20,000.
    const others: string[] = [];
    const last = SMALL.get(this.word(n.end - 1) ?? "");
    const scale = SCALE.get(this.word(n.end - 2) ?? "") ?? 0n;
    if (last && (scale === 100_000n || scale === 10_000_000n))
      others.push(plainOf(add(n.value, make(BigInt(last) * (scale / 100n - 1n), 1n))));
    // In "পাঁচ দুই হাজার টাকা" a number was said that does not fit.
    const stray = i > this.used && SMALL.has(before ?? "") && before !== nfc("এক");
    others.push(...this.misheard(i, n, before, next));
    return {
      kind: unit === "money" || unit === "percent" ? unit : "number",
      value,
      sure: others.length === 0 && !stray,
      others,
      end,
      edits: written,
      ...((taka || /^(?:৳|tk|bdt|শতকরা)$/.test(before ?? "")) && { start: i - 1 }),
    };
  }

  /** What the number may be when a word beside it is a misheard part of it. */
  private misheard(
    i: number,
    n: { value: Q; end: number },
    before: string | undefined,
    next: string | undefined,
  ): string[] {
    const words = this.words.slice(i, n.end).map((w) => w.text);
    const scaleOf = (w: string): bigint | undefined =>
      SCALE.get(w) ?? (HUNDRED.has(w) ? 100n : undefined);
    const first = words.map(scaleOf).find((s) => s !== undefined);
    const part = MISHEARD_PART.get(before ?? "");
    if (part && first !== undefined && this.near(i - 1)) {
      const [whole, share] = part;
      const bare = scaleOf(words[0] as string) !== undefined;
      // দের needs the unit right after it, and সারে needs a number between.
      if (whole !== bare) return [];
      const change = mul(whole ? add(share, make(-1n, 1n)) : share, make(first, 1n));
      return [plainOf(add(n.value, change))];
    }
    const hundreds = /^(.+?)(?:শো|শত|শ)$/.exec(next ?? "");
    const digit = MISHEARD_HUNDREDS.get(hundreds?.[1] ?? "");
    const last = SCALE.get(words.at(-1) as string);
    if (digit !== undefined && last !== undefined && last >= 1000n && this.near(n.end - 1))
      return [plainOf(add(n.value, make(BigInt(digit) * 100n, 1n)))];
    return [];
  }

  read(i: number): Reading | null {
    return this.digits(i) ?? this.dates(i) ?? this.time(i) ?? this.range(i) ?? this.number(i);
  }
}

/**
 * Find the exact values in Bangla that was spoken: amounts, phone numbers, dates, times, percentages,
 * codes and counts. Give it the text from any speech recogniser. It does not listen itself.
 *
 * A value with `sure: false` can mean something else. Show it to the person before money moves.
 *
 * @example
 * fromSpeech("রহিমকে দেড় হাজার টাকা পাঠাও").values[0] // { kind: "money", value: "1500", ... }
 */
export function fromSpeech(input: string, opts: FromSpeechOptions = {}): SpeechResult {
  if (typeof input !== "string") throw new TypeError("fromSpeech expects a string");
  const original = nfc(input).replace(/[\u200B-\u200D\uFEFF]/g, "");
  const reader = new Reader(toEnglishDigits(original).toLowerCase(), opts.today ?? new Date());
  const values: SpokenValue[] = [];
  const edits: Edit[] = [];
  for (let i = 0; i < reader.words.length;) {
    const got = reader.read(i);
    if (!got) {
      i++;
      continue;
    }
    const { end, edits: changes, start = i, ...value } = got;
    const from = (reader.words[start] as Word).from;
    const to = (reader.words[end - 1] as Word).to;
    const said = original.slice(from, to);
    const last = values.at(-1);
    // One in the night of the 25th is already the 26th.
    if (
      last?.kind === "date" &&
      value.kind === "time" &&
      value.value < "05:00" &&
      said.startsWith(NIGHT)
    ) {
      last.sure = false;
      last.others = [
        new Date(Date.parse(last.value) + DAY_MS).toISOString().slice(0, 10),
        ...last.others,
      ];
    }
    values.push({ ...value, said });
    edits.push(...changes);
    i = reader.used = end;
  }
  let text = "";
  let at = 0;
  for (const e of edits.sort((a, b) => a.from - b.from)) {
    text += original.slice(at, e.from) + e.text;
    at = e.to;
  }
  text += original.slice(at);
  return {
    text: (opts.digits ?? "bn") === "en" ? toEnglishDigits(text) : toBanglaDigits(text),
    values,
  };
}
