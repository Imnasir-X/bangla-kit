import { toBanglaDigits } from "./digits.js";

/** A Date, a timestamp in ms, an ISO string ("2026-12-14", "2026-12-14T16:30:00+06:00"), or parts. */
export type DateTimeInput =
  | Date
  | number
  | string
  | { year: number; month: number; day: number; hour?: number; minute?: number };

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/** Read any DateTimeInput as wall-clock parts at the given UTC offset. Date-only strings and parts are taken as-is. */
export function toLocalParts(input: DateTimeInput, offsetHours: number): LocalParts {
  if (typeof input === "object" && input !== null && !(input instanceof Date)) {
    const { year, month, day, hour = 0, minute = 0 } = input;
    if (![year, month, day, hour, minute].every(Number.isInteger)) {
      throw new TypeError("Date parts must be integers");
    }
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      throw new RangeError(`Invalid date ${year}-${month}-${day} ${hour}:${minute}`);
    }
    return { year, month, day, hour, minute };
  }
  if (typeof input === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (m) {
      return toLocalParts(
        { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) },
        offsetHours,
      );
    }
  }
  const t = toTimestamp(input);
  const local = new Date(t + offsetHours * 3_600_000);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
    hour: local.getUTCHours(),
    minute: local.getUTCMinutes(),
  };
}

function toTimestamp(input: unknown): number {
  if (input instanceof Date || typeof input === "number" || typeof input === "string") {
    const t = new Date(input).getTime();
    if (!Number.isNaN(t)) return t;
  }
  throw new TypeError(`Not a valid date: ${String(input)}`);
}

export type TimeOfDay = "ভোর" | "সকাল" | "দুপুর" | "বিকাল" | "সন্ধ্যা" | "রাত";

/**
 * The Bangla period of the day for an hour 0-23:
 * ভোর 4-5, সকাল 6-11, দুপুর 12-14, বিকাল 15-17, সন্ধ্যা 18-19, রাত 20-3.
 */
export function timeOfDay(hour: number): TimeOfDay {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new RangeError(`Hour must be an integer from 0 to 23, got ${hour}`);
  }
  if (hour >= 4 && hour < 6) return "ভোর";
  if (hour >= 6 && hour < 12) return "সকাল";
  if (hour >= 12 && hour < 15) return "দুপুর";
  if (hour >= 15 && hour < 18) return "বিকাল";
  if (hour >= 18 && hour < 20) return "সন্ধ্যা";
  return "রাত";
}

export interface FormatTimeOptions {
  /** clock: "বিকাল ৪:৩০" (default). words: "বিকাল ৪টা ৩০ মিনিট". */
  style?: "clock" | "words";
  /** Output digits. Default bn. */
  digits?: "bn" | "en";
  /** Hours east of UTC used to read a Date or timestamp. Default 6 (Bangladesh). */
  utcOffsetHours?: number;
}

/**
 * Write a time the way it is said in Bangla, with the period of the day and a 12-hour clock.
 * Accepts anything DateTimeInput accepts, or "HH:MM" (24-hour).
 *
 * @example formatTime("16:30") // "বিকাল ৪:৩০"
 * @example formatTime("07:00", { style: "words" }) // "সকাল ৭টা"
 */
export function formatTime(
  input: DateTimeInput = new Date(),
  opts: FormatTimeOptions = {},
): string {
  let hour: number;
  let minute: number;
  const hm = typeof input === "string" ? /^(\d{1,2}):(\d{2})$/.exec(input.trim()) : null;
  if (hm) {
    hour = Number(hm[1]);
    minute = Number(hm[2]);
    if (hour > 23 || minute > 59) throw new RangeError(`Invalid time "${String(input)}"`);
  } else {
    ({ hour, minute } = toLocalParts(input, opts.utcOffsetHours ?? 6));
  }
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const style = opts.style ?? "clock";
  let clock: string;
  if (style === "clock") clock = `${h12}:${String(minute).padStart(2, "0")}`;
  else if (style === "words") clock = minute === 0 ? `${h12}টা` : `${h12}টা ${minute} মিনিট`;
  else throw new RangeError(`Unknown style "${String(style)}"`);
  const out = `${timeOfDay(hour)} ${clock}`;
  return opts.digits === "en" ? out : toBanglaDigits(out);
}

export interface RelativeTimeOptions {
  /** Output digits. Default bn. */
  digits?: "bn" | "en";
}

const UNITS: [limitSeconds: number, seconds: number, word: string][] = [
  [3_600, 60, "মিনিট"],
  [86_400, 3_600, "ঘণ্টা"],
  [7 * 86_400, 86_400, "দিন"],
  [30 * 86_400, 7 * 86_400, "সপ্তাহ"],
  [365 * 86_400, 30 * 86_400, "মাস"],
  [Infinity, 365 * 86_400, "বছর"],
];

/**
 * How long ago or how far ahead a time is, in Bangla: "এইমাত্র", "৫ মিনিট আগে",
 * "গতকাল", "আগামীকাল", "৩ দিন পরে", "২ বছর আগে". Values are rounded down.
 *
 * @example relativeTime(Date.now() - 3 * 3600_000) // "৩ ঘণ্টা আগে"
 */
export function relativeTime(
  input: DateTimeInput,
  base: DateTimeInput = new Date(),
  opts: RelativeTimeOptions = {},
): string {
  const toMs = (v: DateTimeInput) =>
    typeof v === "object" && !(v instanceof Date)
      ? Date.UTC(v.year, v.month - 1, v.day, v.hour ?? 0, v.minute ?? 0) - 6 * 3_600_000
      : toTimestamp(v);
  const diff = (toMs(input) - toMs(base)) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "এইমাত্র";
  const [, size, word] = UNITS.find(([limit]) => abs < limit) as (typeof UNITS)[number];
  const n = Math.floor(abs / size);
  if (word === "দিন" && n === 1) return diff < 0 ? "গতকাল" : "আগামীকাল";
  const out = `${n} ${word} ${diff < 0 ? "আগে" : "পরে"}`;
  return opts.digits === "en" ? out : toBanglaDigits(out);
}
