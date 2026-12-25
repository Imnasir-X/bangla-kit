import { GREGORIAN_MONTHS } from "./data.js";
import { toEnglishDigits } from "./digits.js";
import { list, nfc } from "./internal/numbers.js";
import { MONTHS, monthOf } from "./internal/months.js";
import { toOrdinal } from "./ordinal.js";
import { isValidPhone, parsePhone } from "./phone.js";
import { timeOfDay } from "./time.js";
import { integerToWords, toTaka, toWords } from "./words.js";

const WORDS = { hundred: "colloquial", lakh: "লাখ" } as const;
const say = (n: string): string => toWords(n.replace(/,/g, ""), WORDS);
const oneByOne = (digits: string): string => [...digits].map((d) => toWords(d)).join(" ");

const FIRST_DAYS = ["পয়লা", "দোসরা", "তেসরা", "চৌঠা"];
const sayDay = (day: number): string =>
  FIRST_DAYS[day - 1] ?? integerToWords(BigInt(day)) + (day <= 18 ? "ই" : "ে");
/** 1971 is said উনিশশো একাত্তর, 2026 is said দুই হাজার ছাব্বিশ. */
const sayYear = (year: string): string => {
  const n = Number(year);
  if (n < 1100 || n >= 2000 || n % 1000 < 100) return say(year);
  const rest = n % 100;
  return `${integerToWords(BigInt(Math.floor(n / 100)))}শো${rest ? ` ${integerToWords(BigInt(rest))}` : ""}`;
};
const sayDate = (d: string, m: number, y: string | undefined): string | null =>
  m < 1 || m > 12 || Number(d) < 1 || Number(d) > 31
    ? null
    : `${sayDay(Number(d))} ${GREGORIAN_MONTHS[m - 1]}${y ? ` ${sayYear(y)}` : ""}`;

/** চারটা, সোয়া চারটা, সাড়ে চারটা, পৌনে পাঁচটা, দেড়টা, আড়াইটা, চারটা দশ মিনিট. */
function sayClock(hour: number, minute: number): string {
  const h = hour % 12 || 12;
  const name = (x: number): string => `${integerToWords(BigInt(x))}টা`;
  if (minute === 0) return name(h);
  if (minute === 15) return `সোয়া ${name(h)}`;
  if (minute === 30) return h === 1 ? "দেড়টা" : h === 2 ? "আড়াইটা" : `সাড়ে ${name(h)}`;
  if (minute === 45) return `পৌনে ${name((h % 12) + 1)}`;
  return `${name(h)} ${integerToWords(BigInt(minute))} মিনিট`;
}

/** চারটা becomes চারটায়, "at four". */
const at = (clock: string, on: boolean): string =>
  !on ? clock : clock.endsWith("টা") ? `${clock}য়` : `${clock}ে`;

const NETWORKS: Record<string, string> = {
  "2": "টুজি",
  "3": "থ্রিজি",
  "4": "ফোরজি",
  "5": "ফাইভজি",
};
const LETTER_UNITS: Record<string, string> = {
  gb: "জিবি",
  mb: "এমবি",
  kb: "কেবি",
  tb: "টিবি",
  gbps: "জিবিপিএস",
  mbps: "এমবিপিএস",
  kg: "কেজি",
  km: "কিলোমিটার",
  cm: "সেন্টিমিটার",
  "°c": "ডিগ্রি সেলসিয়াস",
  "°": "ডিগ্রি",
};
const SCALE = "(হাজার|লাখ|লক্ষ|কোটি|মিলিয়ন|বিলিয়ন|lakh|lac|crore|million|billion)";
const SCALE_SAID: Record<string, string> = {
  lakh: "লাখ",
  lac: "লাখ",
  crore: "কোটি",
  million: "মিলিয়ন",
  billion: "বিলিয়ন",
};
const NUM = "(\\d+(?:,\\d{2,3})*(?:\\.\\d+)?)";
const B = "(?<![\\d.,])";
const PERIOD = "(ভোর|সকাল|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত)";
/** Left exactly as written: links, with or without http, and email addresses. */
const KEEP =
  /(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}\.[\w.]+|(?<![\w.-])(?:[a-z0-9][a-z0-9-]{0,62}\.){1,5}(?:com|net|org|bd|io|app|info|xyz)\b(?:\/\S*)?/gi;
const MONTH = `(${MONTHS.join("|")})[a-z]*(?![\\p{L}\\p{M}])`;
const CODE = nfc(
  "(কোড|ওটিপি|পিন|code|otp|pin|অ্যাকাউন্ট|একাউন্ট|account|a\\/c|এনআইডি|nid)((?:\\s*(?:নম্বর|নাম্বার|নং|number|no\\.?|হলো|হল|is|[:#-]))*\\s*)",
);

type Rule = [RegExp, (...m: string[]) => string | null];

const RULES: Rule[] = [
  [/(?<=^|[\s(])[-−](?=\d)/g, () => "মাইনাস "],
  [
    /(?<![\d.,])([2-5])\s?(?:g|জি)(?![a-z\u0980-\u09FF])/gi,
    (_, n) => NETWORKS[n as string] as string,
  ],
  // *121# is said star one two one hash.
  [
    /[*#][\d*#]*#/g,
    (all) =>
      [...(all as string)]
        .map((c) => (c === "*" ? "স্টার" : c === "#" ? "হ্যাশ" : toWords(c)))
        .join(" "),
  ],
  [
    /(?<![\d.,]|(?:৳|tk|bdt)\.?\s?)\+?\d(?:[\s-]?\d){9,13}(?![\d]|,\d)/gi,
    (all) => {
      const digits = (all as string).replace(/[\s-]/g, "");
      if (!isValidPhone(digits)) return null;
      const n = parsePhone(digits).national;
      return [n.slice(0, 5), n.slice(5, 8), n.slice(8)].map(oneByOne).join(", ");
    },
  ],
  [
    new RegExp(`${CODE}(\\d{3,})(?![\\d.,]*\\d)`, "gi"),
    (_, name, gap, digits) => `${name}${gap}${oneByOne(digits as string)}`,
  ],
  [/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, (_, y, m, d) => sayDate(d as string, Number(m), y)],
  // Day first, as in Bangladesh, unless only the other way is possible.
  [
    /(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/g,
    (_, a, b, y) =>
      Number(b) > 12 ? sayDate(b as string, Number(a), y) : sayDate(a as string, Number(b), y),
  ],
  [
    new RegExp(
      `${B}(\\d{1,2})\\s?(?:st|nd|rd|th|ই|শে|লা|রা|ঠা|এ)?\\s+${MONTH}(?:(,?\\s+)(\\d{4})(?!\\d))?`,
      "giu",
    ),
    (_, d, month, _gap, y) => sayDate(d as string, monthOf((month as string).toLowerCase()), y),
  ],
  [
    /(?<!\d)([12]\d{3})(\s*(?:সাল|সন|খ্রিস্টাব্দ|বঙ্গাব্দ))/g,
    (_, y, word) => sayYear(y as string) + word,
  ],
  [
    new RegExp(`(?<![\\p{L}\\p{M}])${MONTH}\\s+(\\d{1,2}),?\\s+(\\d{4})(?!\\d)`, "giu"),
    (_, month, d, y) => sayDate(d as string, monthOf((month as string).toLowerCase()), y),
  ],
  // ১৯৮১ থেকে ১৯৮৩ সাল: the second year is in words by now.
  [
    new RegExp(
      `(?<!\\d)([12]\\d{3})(?=\\s*(?:থেকে|ও|এবং|বা|,|-|–)\\s*(?:উনিশশো|আঠারোশো|সতেরোশো|দুই হাজার)[^,।]{0,20}সাল)`,
      "g",
    ),
    (_, y) => sayYear(y as string),
  ],
  [
    new RegExp(
      `(?<![\\p{L}\\p{M}])(${MONTHS.join("|")})([a-z]*,?\\s+)([12]\\d{3})(?![\\d.,]*\\d)`,
      "giu",
    ),
    (_, month, gap, y) => `${month}${gap}${sayYear(y as string)}`,
  ],
  // 16:30, বিকাল ৪:৩০, 4:30 PM
  [
    new RegExp(
      `(?:${PERIOD}\\s+)?(?<!\\d)(\\d{1,2}):([0-5]\\d)(?::[0-5]\\d)?(?!\\d)(?:\\s?(am|pm)(?![a-z]))?(\\s?(?:টা|টায়|-?এ)(?![\\u0980-\\u09FF]))?`,
      "gi",
    ),
    (_, period, h, m, half, ending) => {
      let hour = Number(h);
      if (hour > 23) return null;
      let part = period;
      if (half) hour = (hour % 12) + (half.toLowerCase() === "pm" ? 12 : 0);
      // 09:30 and 16:30 are 24-hour. 4:30 alone does not say which half of the day.
      if (
        !part &&
        (half ||
          hour > 12 ||
          ((h as string).length === 2 && hour !== 10 && hour !== 11 && hour !== 12))
      )
        part = timeOfDay(hour);
      return `${part ? `${part} ` : ""}${at(sayClock(hour, Number(m)), /[এয]/.test(ending ?? ""))}`;
    },
  ],
  // ৳১.৫ লাখ, Tk 5 lakh, ৳১,২৫০.৫০
  [
    new RegExp(`(?:৳|\\btk\\.?|\\bbdt)\\s*${NUM}\\s*${SCALE}(?:\\s*টাকা)?`, "gi"),
    (_, n, scale) =>
      `${say(n as string)} ${SCALE_SAID[(scale as string).toLowerCase()] ?? scale} টাকা`,
  ],
  [
    new RegExp(`(?:৳|\\btk\\.?|\\bbdt)\\s*${NUM}(?:\\s*\\/-|\\s*টাকা(?![\\u0980-\\u09FF]))?`, "gi"),
    (_, n) => toTaka((n as string).replace(/,/g, ""), { ...WORDS, only: false }),
  ],
  [
    new RegExp(`${B}${NUM}\\s*(?:৳|\\/-|tk\\b\\.?|taka\\b|bdt\\b)`, "gi"),
    (_, n) => toTaka((n as string).replace(/,/g, ""), { ...WORDS, only: false }),
  ],
  [
    new RegExp(`${B}(\\d+(?:,\\d{2,3})*\\.\\d{1,2})\\s*টাকা(?![\\u0980-\\u09FF])`, "g"),
    (_, n) => toTaka((n as string).replace(/,/g, ""), { ...WORDS, only: false }),
  ],
  // ৫-৭ দিন
  [
    new RegExp(`${B}${NUM}\\s?[-–]\\s?${NUM}(?![\\d-])(\\s*%)?`, "g"),
    (_, a, b, percent) => `${say(a as string)} থেকে ${say(b as string)}${percent ? " শতাংশ" : ""}`,
  ],
  [
    new RegExp(`${B}(\\d{1,3})(?:ম|য়|র্থ|ষ্ঠ|তম)(?![\\u0980-\\u09FF])`.normalize("NFC"), "g"),
    (_, n) => (Number(n) > 0 ? toOrdinal(Number(n)) : null),
  ],
  [new RegExp(`${B}${NUM}\\s*%`, "g"), (_, n) => `${say(n as string)} শতাংশ`],
  [
    new RegExp(`${B}${NUM}\\s?(${Object.keys(LETTER_UNITS).join("|")})(?![a-z])`, "gi"),
    (_, n, unit) => `${say(n as string)} ${LETTER_UNITS[(unit as string).toLowerCase()]}`,
  ],
  // An account number, or anything that starts with 0, is read one digit at a time.
  [/(?<![\d.,])(?:0\d+|\d{10,})(?![\d.,]*\d)/g, (all) => oneByOne(all as string)],
  // ৫০০টাকা and টিভি৪ need a space, ৫টি and ১০টায় do not.
  [
    new RegExp(`(?<=([\\p{L}\\p{M}])?)${NUM}(?=(\\p{L})?)`, "gu"),
    (_, before, n, after) => `${before ? " " : ""}${say(n as string)}${after ? "\uE000" : ""}`,
  ],
];

const JOINED = list("টা টি টে জন বার গুণ খানা ই এ");
const glue = (text: string): string =>
  text.replace(/\uE000([\p{L}\p{M}]*)/gu, (_, next: string) =>
    JOINED.some((j) => next.startsWith(j)) && !next.startsWith("টাকা") ? next : ` ${next}`,
  );

/**
 * Write a text the way it is read aloud, for a text-to-speech voice or an IVR recording. Amounts,
 * dates, times, phone numbers, codes and percentages become words. Links are left alone.
 *
 * @example
 * toSpeech("বিল ৳১,২৫০, শেষ তারিখ 16/12/2026") // "বিল এক হাজার দুইশো পঞ্চাশ টাকা, শেষ তারিখ ষোলোই ডিসেম্বর দুই হাজার ছাব্বিশ"
 */
export function toSpeech(input: string): string {
  if (typeof input !== "string") throw new TypeError("toSpeech expects a string");
  const text = nfc(input);
  let out = "";
  let at = 0;
  const speak = (part: string): string => {
    let s = toEnglishDigits(part);
    for (const [pattern, read] of RULES)
      s = s.replace(pattern, (...m: string[]) => read(...m) ?? (m[0] as string));
    return glue(s);
  };
  for (const m of text.matchAll(KEEP)) {
    out += speak(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  return out + speak(text.slice(at));
}
