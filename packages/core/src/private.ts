import { toEnglishDigits } from "./digits.js";
import { isValidPhone, parsePhone } from "./phone.js";
import { soundDistance, soundKey, soundLimit } from "./sound.js";

export type DetailKind =
  | "PHONE"
  | "NID"
  | "CARD"
  | "ACCOUNT"
  | "EMAIL"
  /** An OTP, PIN, CVV or password. */
  | "CODE"
  | "PASSPORT"
  | "TIN"
  | "BIRTHDATE"
  | "TRANSACTION"
  /** One of the names you gave. */
  | "NAME"
  /** A long number that nothing near it explains. */
  | "NUMBER";

export interface HiddenDetail {
  /** What stands in the text now, such as [PHONE_1]. */
  label: string;
  kind: DetailKind;
  /** What was there, as written the first time. */
  value: string;
}

export interface HideOptions {
  /** Names to hide, in Bangla or English letters. Any spelling that sounds the same is hidden. */
  names?: readonly string[];
  /** Kinds to leave in the text. */
  keep?: readonly DetailKind[];
  /** What an earlier call found, so that one conversation keeps the same labels. */
  found?: readonly HiddenDetail[];
}

export interface HideResult {
  /** The text with labels in it. */
  text: string;
  /** What each label stands for, with those from an earlier call. Keep this on your side. */
  found: HiddenDetail[];
}

interface Span {
  from: number;
  to: number;
  kind: DetailKind;
}

/** Letters with a dot below are stored in two ways. */
const bn = (s: string): string =>
  s.normalize("NFC").replace(/[যডঢ]\u09BC/g, (c) => {
    const one = { য: "\u09DF", ড: "\u09DC", ঢ: "\u09DD" }[c[0] as string] as string;
    return `(?:${c}|${one})`;
  });
const near = (words: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${bn(words)})(?![a-z])`, "giu");

/** What the words beside a long number say it is. */
const CONTEXT: readonly (readonly [DetailKind, RegExp])[] = [
  ["NUMBER", near("imei|tracking|order|meter|আইএমইআই|অর্ডার|মিটার")],
  ["PASSPORT", near("passport|পাসপোর্ট")],
  ["TIN", near("e-?tin|tin|ই-?টিন|টিন")],
  [
    "NID",
    near(
      "nid(?: card)?|n\\.i\\.d|national id(?: card)?|voter|smart card|এনআইডি|জাতীয় পরিচয়|ভোটার|স্মার্ট কার্ড",
    ),
  ],
  ["ACCOUNT", near("account|acc|a/c|ac no|একাউন্ট|অ্যাকাউন্ট|হিসাব|rocket|রকেট")],
  ["CARD", near("card|visa|mastercard|debit|credit|কার্ড|ভিসা")],
];
const MONEY_BEFORE = /(?:৳|\btk\.?|\bbdt|\btaka|টাকা)\s*$/i;
const COUNT_AFTER = /^\s*(?:৳|টাকা|taka|tk\b|bdt|\/-|জন|people|users|customers)/i;
const MONTH =
  "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|জানু|ফেব্রু|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টে|অক্টো|নভে|ডিসে";
const DATE = `\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{1,4}|\\d{1,2}(?:st|nd|rd|th|ই|শে)?\\s+(?:${MONTH})[\\p{L}\\p{M}]*,?\\s+\\d{4}`;
const WHOLE_DATE = /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})$/;

/** Patterns that need no more thought. When there is a group, only the group is hidden. */
const PATTERNS: readonly (readonly [DetailKind, RegExp])[] = [
  ["EMAIL", /[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,4}/giu],
  [
    "CODE",
    new RegExp(
      bn(
        "(?:password|passwd|পাসওয়ার্ড)\\s*(?:(?:is|holo|হলো|হল|[:=])\\s*(?=\\S{3})|(?=\\S{0,63}\\d)(?=\\S{4}))(\\S{3,64})",
      ),
      "giu",
    ),
  ],
  [
    "CODE",
    new RegExp(
      `(?<![\\p{L}\\p{M}])(?:${bn("otp|pin|cvv|cvc|ওটিপি|পিন|সিভিভি|verification code")})[^\\d*#\\n]{0,16}(?<!\\*)(\\d{3,8}(?:[ -]\\d{3,4})?)(?!\\d|\\s*(?:tk|taka|টাকা))`,
      "giu",
    ),
  ],
  [
    "TRANSACTION",
    /(?:trx\s?id|txn\s?id|transaction\s?id|ট্রানজেকশন আইডি|ট্রানজ্যাকশন আইডি)[^a-z0-9\n]{0,6}((?=[a-z]*\d)[a-z0-9]{8,14})(?![a-z0-9])/giu,
  ],
  ["PASSPORT", /(?<![a-z0-9])(?!tk)[a-z]{1,2}\d{7,8}(?![a-z0-9])/giu],
  [
    "BIRTHDATE",
    new RegExp(`(?:জন্ম|\\bdob\\b|birth|\\bborn\\b|jonmo)[^\\d\\n]{0,20}(${DATE})`, "giu"),
  ],
  // Any single separator can stand between the digits of a phone number.
  [
    "PHONE",
    /(?<!\d)(?:\(?(?:\+|00)?880?\)?[\s.()-]{0,3}0?|\(?0)1[\s.\-\u2010-\u2015/,]?[3-9](?:[\s.()\-\u2010-\u2015/,\u200B-\u200F\u2060]{0,3}\d){8}(?!\d)/gu,
  ],
];

function passesLuhn(digits: string): boolean {
  let sum = 0;
  [...digits].reverse().forEach((c, i) => {
    const d = Number(c) * (i % 2 ? 2 : 1);
    sum += d > 9 ? d - 9 : d;
  });
  return sum % 10 === 0;
}

/** The nearest word that says what a number is: up to 32 characters before, or 16 after. */
function contextOf(text: string, from: number, to: number): DetailKind | undefined {
  const before = (
    /[^\n।?!]*$/.exec(text.slice(Math.max(0, from - 32), from)) as RegExpExecArray
  )[0];
  const after = (/^[^\n।?!,;]*/.exec(text.slice(to, to + 16)) as RegExpExecArray)[0];
  let best: { kind: DetailKind; gap: number } | undefined;
  for (const [kind, words] of CONTEXT) {
    for (const m of before.matchAll(words)) {
      const gap = before.length - m.index - m[0].length;
      if (!best || gap < best.gap) best = { kind, gap };
    }
    if (!best) for (const m of after.matchAll(words)) best ??= { kind, gap: 32 + m.index };
  }
  return best?.kind;
}

function longNumbers(text: string, taken: (from: number, to: number) => boolean): Span[] {
  const out: Span[] = [];
  const look = (from: number, run: string): void => {
    const to = from + run.length;
    const digits = run.replace(/\D/g, "");
    if (digits.length < 7 || taken(from, to)) return;
    const groups = run.split(/[\s\-\u2010-\u2015]/);
    const context = contextOf(text, from, to);
    const card =
      digits.length >= 13 &&
      digits.length <= 19 &&
      (groups.length === 4 && groups.every((g) => g.length === 4) ? true : passesLuhn(digits));
    if (/\s/.test(run) && !card && !(context && groups.every((g) => g.length >= 3))) {
      // "500 1200 3000" is a list, not one number.
      for (const m of run.matchAll(/\S+/g)) if (m[0] !== run) look(from + m.index, m[0]);
      return;
    }
    // A version number, or a decimal.
    if (!context && /\d\.\d/.test(run) && !card) return;
    if (WHOLE_DATE.test(run)) return;
    if (
      !context &&
      !(card && digits.length >= 15) &&
      (MONEY_BEFORE.test(text.slice(Math.max(0, from - 8), from)) ||
        COUNT_AFTER.test(text.slice(to, to + 12)))
    )
      return;
    let kind: DetailKind = context ?? "NUMBER";
    if (!context) {
      if (card) kind = "CARD";
      else if (isValidPhone(digits)) kind = "PHONE";
      else if (/^01[3-9]\d{9}$/.test(digits)) kind = "ACCOUNT";
    } else if (card && kind === "ACCOUNT" && groups.length === 4) kind = "CARD";
    out.push({ from, to, kind });
  };
  for (const m of text.matchAll(/(?<![\d*#,])\d(?:[\s.\-\u2010-\u2015]?\d){6,}(?![\d*#]|,\d)/g))
    look(m.index, m[0]);
  return out;
}

function nameSpans(text: string, names: readonly string[]): Span[] {
  const keys = names
    .flatMap((n) => n.split(/[\s.]+/))
    .map(soundKey)
    .filter((k) => k.length >= 3);
  if (keys.length === 0) return [];
  const out: Span[] = [];
  for (const m of text.matchAll(/[a-z]+|[\u0980-\u09E3\u09F0-\u09FF]+/gi)) {
    const key = soundKey(m[0]);
    if (
      !keys.some(
        (k) => key[0] === k[0] && soundDistance(key, k) <= Math.max(0.4, soundLimit(k) / 2),
      )
    )
      continue;
    const last = out[out.length - 1];
    if (last && /^[\s.]+$/.test(text.slice(last.to, m.index))) last.to = m.index + m[0].length;
    else out.push({ from: m.index, to: m.index + m[0].length, kind: "NAME" });
  }
  return out;
}

const sameAs = (kind: DetailKind, value: string): string => {
  const v = toEnglishDigits(value);
  if (kind === "PHONE") {
    const plain = v.replace(/[^\d+]/g, "");
    return isValidPhone(plain) ? parsePhone(plain).national : plain;
  }
  if (kind === "NAME")
    return v
      .split(/[\s.]+/)
      .map(soundKey)
      .join(" ");
  if (kind === "CODE") return v;
  return v.toLowerCase().replace(/[\s-]/g, "");
};

/**
 * Take private details out of a text before you give it to an AI or another service. Phone, NID,
 * card, account and passport numbers, emails, OTPs, PINs, passwords, birth dates and transaction IDs
 * become labels such as [PHONE_1], in Bangla or English digits. Amounts and dates stay.
 *
 * It finds numbers by how they are written. It does not find names or addresses, except the names
 * you give it, or numbers written as words. Look at the text before you send it.
 *
 * @example hideDetails("আমার নম্বর ০১৭১২৩৪৫৬৭৮").text // "আমার নম্বর [PHONE_1]"
 */
export function hideDetails(text: string, opts: HideOptions = {}): HideResult {
  if (typeof text !== "string") throw new TypeError("hideDetails expects a string");
  const plain = toEnglishDigits(text);
  const spans: Span[] = [];
  const taken = (from: number, to: number): boolean =>
    spans.some((s) => from < s.to && to > s.from);
  const add = (s: Span): void => {
    if (!taken(s.from, s.to)) spans.push(s);
  };
  for (const [kind, pattern] of PATTERNS)
    for (const m of plain.matchAll(pattern)) {
      const part = m[1] ?? m[0];
      const from = m.index + m[0].lastIndexOf(part);
      add({ from, to: from + part.length, kind });
    }
  for (const s of longNumbers(plain, taken)) add(s);
  for (const s of nameSpans(text, opts.names ?? [])) add(s);

  const found = [...(opts.found ?? [])];
  const labels = new Map(found.map((f) => [f.kind + sameAs(f.kind, f.value), f.label]));
  const used = new Set([...found.map((f) => f.label), ...(text.match(/\[[A-Z]+_\d+\]/g) ?? [])]);
  let out = "";
  let at = 0;
  for (const s of spans.sort((a, b) => a.from - b.from)) {
    if (opts.keep?.includes(s.kind)) continue;
    const value = text.slice(s.from, s.to);
    const key = s.kind + sameAs(s.kind, value);
    let label = labels.get(key);
    if (label === undefined) {
      let n = 1;
      while (used.has(`[${s.kind}_${n}]`)) n++;
      label = `[${s.kind}_${n}]`;
      used.add(label);
      labels.set(key, label);
      found.push({ label, kind: s.kind, value });
    }
    out += text.slice(at, s.from) + label;
    at = s.to;
  }
  return { text: out + text.slice(at), found };
}

export interface RestoreResult {
  text: string;
  /** Labels that the answer left out. Often fine, since an answer need not repeat every number. */
  missing: string[];
  /** Labels in the answer that never existed, so the AI made them up. */
  unknown: string[];
}

/** Put the private details back in an answer. Labels the AI wrote a little differently still work. */
export function restoreDetails(text: string, found: readonly HiddenDetail[]): RestoreResult {
  const byLabel = new Map(found.map((f) => [f.label, f.value]));
  const kinds = [...new Set(found.map((f) => f.kind))].join("|");
  const seen = new Set<string>();
  const unknown = new Set<string>();
  const put = (whole: string, kind: string, n: string): string => {
    const label = `[${kind.toUpperCase()}_${Number(toEnglishDigits(n))}]`;
    const value = byLabel.get(label);
    if (value === undefined) {
      unknown.add(label);
      return whole;
    }
    seen.add(label);
    return value;
  };
  const labels = `(${kinds || "PHONE"})[_ -]?([\\d০-৯]{1,4})`;
  const out = text
    .replace(
      new RegExp(`\\\\?\\[\\s*${labels.replace("[_ -]?", "\\\\?[_ -]?")}\\s*\\\\?\\]`, "gi"),
      put,
    )
    .replace(new RegExp(`(?<![A-Za-z\\[])${labels.replace("[_ -]?", "_")}(?![\\d০-৯])`, "g"), put);
  return {
    text: out,
    missing: found.map((f) => f.label).filter((l) => !seen.has(l)),
    unknown: [...unknown],
  };
}
