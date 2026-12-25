import { BANGLA_MONTHS, GREGORIAN_MONTHS, WEEKDAYS } from "./data.js";
import { toBanglaDigits, toEnglishDigits } from "./digits.js";
import { toLocalParts, type DateTimeInput } from "./time.js";

export interface GregorianDate {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
  /** YYYY-MM-DD. */
  iso: string;
  /** Bangla weekday, e.g. "সোমবার". */
  weekday: string;
  /** e.g. "১৪ ডিসেম্বর ২০২৬". */
  formatted: string;
}

export type BanglaDateInput = string | { year: number; month: number; day: number };

const DAY_MS = 86_400_000;

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Common alternative spellings of the Bangla month names. */
const MONTH_VARIANTS: Record<string, number> = {
  জৈষ্ঠ: 2,
  জৈষ্ঠ্য: 2,
  জ্যৈষ্ঠ্য: 2,
  আষাড়: 3,
  আষাঢ: 3,
  শ্রাবন: 4,
  অগ্রহায়ন: 8,
  অঘ্রাণ: 8,
  অঘ্রান: 8,
  ফালগুন: 11,
  চৈত: 12,
};
/** Bangla month names and their common spellings, 1 to 12. */
export const MONTH_INDEX = new Map<string, number>([
  ...BANGLA_MONTHS.map((m, i) => [m, i + 1] as [string, number]),
  ...Object.entries(MONTH_VARIANTS),
]);

function parseBanglaDateString(text: string): { year: number; month: number; day: number } {
  const tokens = toEnglishDigits(text.normalize("NFC"))
    .replace(/[,।]/g, " ")
    .split(/\s+/)
    .filter((t) => t && t !== "বঙ্গাব্দ" && t !== "সন" && t !== "সাল");
  const m = /^(\d{1,2})$/.test(tokens[0] ?? "") ? tokens : null;
  const month = MONTH_INDEX.get(tokens[1] ?? "");
  if (!m || tokens.length !== 3 || month === undefined || !/^\d{1,4}$/.test(tokens[2] as string)) {
    throw new TypeError(`Not a Bangla date like "২২ কার্তিক ১৪৩৩": "${text}"`);
  }
  return { day: Number(tokens[0]), month, year: Number(tokens[2]) };
}

/**
 * Convert a date in the Bangladesh national calendar (Bangabda, 2019 revision) to Gregorian.
 * The exact inverse of toBanglaDate. Accepts {year, month, day} or text like
 * "২২ কার্তিক ১৪৩৩" or "১ বৈশাখ ১৪৩৩ বঙ্গাব্দ" (common
 * misspellings such as অগ্রহায়ন and জৈষ্ঠ are accepted).
 *
 * @example fromBanglaDate("২২ কার্তিক ১৪৩৩").iso // "2026-11-07"
 */
export function fromBanglaDate(input: BanglaDateInput): GregorianDate {
  let parts: { year: number; month: number; day: number };
  if (typeof input === "string") parts = parseBanglaDateString(input);
  else if (input && typeof input === "object") parts = input;
  else throw new TypeError("fromBanglaDate expects a string or {year, month, day}");
  const { year, month, day } = parts;
  if (![year, month, day].every(Number.isInteger)) {
    throw new TypeError("year, month and day must be integers");
  }
  if (month < 1 || month > 12) throw new RangeError(`Month must be 1 to 12, got ${month}`);
  const startYear = year + 593;
  const lengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startYear + 1) ? 30 : 29, 30];
  const len = lengths[month - 1] as number;
  if (day < 1 || day > len) {
    throw new RangeError(`${BANGLA_MONTHS[month - 1]} ${year} has ${len} days, got ${day}`);
  }
  let offset = day - 1;
  for (let i = 0; i < month - 1; i++) offset += lengths[i] as number;
  const t = Date.UTC(startYear, 3, 14) + offset * DAY_MS;
  const d = new Date(t);
  return gregorianFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function gregorianFromParts(year: number, month: number, day: number): GregorianDate {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    iso: `${year}-${pad(month)}-${pad(day)}`,
    weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] as string,
    formatted: `${toBanglaDigits(day)} ${GREGORIAN_MONTHS[month - 1]} ${toBanglaDigits(year)}`,
  };
}

export interface FormatGregorianDateOptions {
  /** Put the weekday first: "সোমবার, ১৪ ডিসেম্বর ২০২৬". Default false. */
  weekday?: boolean;
  /** Output digits. Default bn. */
  digits?: "bn" | "en";
  /** Hours east of UTC used to read a Date or timestamp. Default 6 (Bangladesh). */
  utcOffsetHours?: number;
}

/**
 * Write a Gregorian date in Bangla: "১৪ ডিসেম্বর ২০২৬".
 *
 * @example formatGregorianDate("2026-12-16", { weekday: true }) // "বুধবার, ১৬ ডিসেম্বর ২০২৬"
 */
export function formatGregorianDate(
  input: DateTimeInput = new Date(),
  opts: FormatGregorianDateOptions = {},
): string {
  const p = toLocalParts(input, opts.utcOffsetHours ?? 6);
  const g = gregorianFromParts(p.year, p.month, p.day);
  let out = opts.weekday ? `${g.weekday}, ${g.formatted}` : g.formatted;
  if (opts.digits === "en") out = toEnglishDigits(out);
  return out;
}
