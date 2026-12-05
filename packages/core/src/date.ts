import { BANGLA_MONTHS, SEASONS, WEEKDAYS } from "./data.js";
import { toBanglaDigits } from "./digits.js";

export type DateInput = Date | string | number | { year: number; month: number; day: number };

export interface BanglaDate {
  /** Bangabda year, e.g. 1433. */
  year: number;
  /** 1 (বৈশাখ) to 12 (চৈত্র). */
  month: number;
  day: number;
  monthName: string;
  season: string;
  weekday: string;
  /** The Gregorian date that was converted, as YYYY-MM-DD. */
  gregorian: string;
  /** e.g. "২২ কার্তিক ১৪৩৩". */
  formatted: string;
}

export interface BanglaDateOptions {
  /**
   * Hours east of UTC used to read a Date or timestamp. Default 6 (Bangladesh, no DST).
   * Ignored for date-only strings and {year, month, day} objects, and for ISO datetime
   * strings, which carry their own offset or are read as Bangladesh wall time.
   */
  utcOffsetHours?: number;
}

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?$/;

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Throw RangeError unless the three parts form a real calendar date. */
function checkYmd(year: number, month: number, day: number): void {
  if (![year, month, day].every(Number.isInteger))
    throw new TypeError("year, month and day must be integers");
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    throw new RangeError(`Invalid date ${year}-${month}-${day}`);
  }
}

/** Minutes east of UTC for an ISO offset such as "+06:00", "-0530" or "Z". */
function offsetMinutes(zone: string): number {
  if (zone === "Z") return 0;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  if (!m) throw new TypeError(`Invalid timezone offset "${zone}"`);
  const hours = Number(m[2]);
  const minutes = Number(m[3]);
  if (hours > 23 || minutes > 59) throw new RangeError(`Invalid timezone offset "${zone}"`);
  return (m[1] === "-" ? -1 : 1) * (hours * 60 + minutes);
}

function toYmd(input: DateInput, offset: number): [number, number, number] {
  if (typeof input === "object" && !(input instanceof Date)) {
    const { year, month, day } = input;
    checkYmd(year, month, day);
    return [year, month, day];
  }

  if (typeof input === "string") {
    const text = input.trim();
    const dateOnly = ISO_DATE.exec(text);
    if (dateOnly) {
      const year = Number(dateOnly[1]);
      const month = Number(dateOnly[2]);
      const day = Number(dateOnly[3]);
      checkYmd(year, month, day);
      return [year, month, day];
    }
    const dateTime = ISO_DATETIME.exec(text);
    if (!dateTime) throw new TypeError(`Not a valid date: ${input}`);
    const year = Number(dateTime[1]);
    const month = Number(dateTime[2]);
    const day = Number(dateTime[3]);
    const hour = Number(dateTime[4]);
    const minute = Number(dateTime[5]);
    const second = Number(dateTime[6] ?? 0);
    if (hour > 23 || minute > 59 || second > 59) throw new RangeError(`Invalid time in ${input}`);
    checkYmd(year, month, day);
    const zone = dateTime[7];
    // No offset means Bangladesh wall time: the date is what the writer meant.
    if (zone === undefined) return [year, month, day];
    const utc = Date.UTC(year, month - 1, day, hour, minute, second) - offsetMinutes(zone) * 60_000;
    const local = new Date(utc + offset * 3_600_000);
    return [local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()];
  }

  const date = input instanceof Date ? input : new Date(input);
  const t = date.getTime();
  if (Number.isNaN(t)) throw new TypeError(`Not a valid date: ${String(input)}`);
  const local = new Date(t + offset * 3_600_000);
  return [local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()];
}

/**
 * Convert a Gregorian date to the Bangladesh national calendar (Bangabda, 2019 revision).
 * বৈশাখ to আশ্বিন have 31 days, কার্তিক to মাঘ and চৈত্র have 30,
 * and ফাল্গুন has 29, or 30 when its February is in a leap year. ১ বৈশাখ is 14 April.
 *
 * Strings must be "YYYY-MM-DD" or an ISO date and time. A datetime without an offset is
 * read as Bangladesh wall time; one with "Z" or an offset is converted as an instant.
 *
 * @example toBanglaDate("2026-11-07").formatted // "২২ কার্তিক ১৪৩৩"
 */
export function toBanglaDate(
  input: DateInput = new Date(),
  opts: BanglaDateOptions = {},
): BanglaDate {
  const [gy, gm, gd] = toYmd(input, opts.utcOffsetHours ?? 6);
  const target = Date.UTC(gy, gm - 1, gd);
  const startYear = target >= Date.UTC(gy, 3, 14) ? gy : gy - 1;
  const year = startYear - 593;
  let dayOfYear = Math.round((target - Date.UTC(startYear, 3, 14)) / DAY_MS);
  const lengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(startYear + 1) ? 30 : 29, 30];
  let month = 0;
  while (dayOfYear >= (lengths[month] as number)) {
    dayOfYear -= lengths[month] as number;
    month += 1;
  }
  const day = dayOfYear + 1;
  const monthName = BANGLA_MONTHS[month] as string;
  const weekday = WEEKDAYS[new Date(target).getUTCDay()] as string;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month: month + 1,
    day,
    monthName,
    season: SEASONS[Math.floor(month / 2)] as string,
    weekday,
    gregorian: `${gy}-${pad(gm)}-${pad(gd)}`,
    formatted: `${toBanglaDigits(day)} ${monthName} ${toBanglaDigits(year)}`,
  };
}
