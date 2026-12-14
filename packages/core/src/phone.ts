import { toBanglaDigits, toEnglishDigits } from "./digits.js";

/** Mobile operator brands, by the prefix a number was first issued under. */
export type Operator = "Grameenphone" | "Robi" | "Airtel" | "Banglalink" | "Teletalk";

/** Operator for each prefix in use (BTRC numbering plan). */
export const OPERATOR_PREFIXES: Readonly<Record<string, Operator>> = Object.freeze({
  "013": "Grameenphone",
  "014": "Banglalink",
  "015": "Teletalk",
  "016": "Airtel",
  "017": "Grameenphone",
  "018": "Robi",
  "019": "Banglalink",
});

export interface PhoneInfo {
  /** 11 digits as dialled inside Bangladesh, e.g. "01712345678". */
  national: string;
  /** E.164, e.g. "+8801712345678". */
  e164: string;
  /** "017" */
  prefix: string;
  /**
   * Operator the prefix was issued to. Numbers can be moved to another operator
   * (mobile number portability), so treat this as a hint, not a fact.
   */
  operator: Operator;
}

export interface FormatPhoneOptions {
  /** national: 01712-345678 (default). international: +880 1712-345678. e164: +8801712345678. */
  style?: "national" | "international" | "e164";
  /** Output digits. Default en. */
  digits?: "en" | "bn";
}

const SEPARATORS = /[\s\-().]/g;
const NATIONAL = /^01[3-9]\d{8}$/;

function toNational(input: string): string | null {
  let s = toEnglishDigits(input.trim()).replace(SEPARATORS, "");
  if (s.startsWith("+880")) s = s.slice(4);
  else if (s.startsWith("00880")) s = s.slice(5);
  else if (s.startsWith("880") && s.length === 13) s = s.slice(3);
  if (s.length === 10 && s.startsWith("1")) s = "0" + s;
  return NATIONAL.test(s) ? s : null;
}

/**
 * Parse a Bangladeshi mobile number written in any common way: 01712345678, 01712-345678,
 * +880 1712 345678, 8801712345678, 00880..., or with Bangla digits ০১৭১২৩৪৫৬৭৮.
 * Throws a TypeError if it is not a valid mobile number.
 */
export function parsePhone(input: string): PhoneInfo {
  if (typeof input !== "string") throw new TypeError("parsePhone expects a string");
  const national = toNational(input);
  if (!national) throw new TypeError(`Not a valid Bangladeshi mobile number: "${input}"`);
  const prefix = national.slice(0, 3);
  return {
    national,
    e164: "+88" + national,
    prefix,
    operator: OPERATOR_PREFIXES[prefix] as Operator,
  };
}

/** True if the input is a valid Bangladeshi mobile number in any common format. */
export function isValidPhone(input: unknown): boolean {
  return typeof input === "string" && toNational(input) !== null;
}

/** Normalise a mobile number to E.164 (+8801712345678). Throws if invalid. */
export function normalizePhone(input: string): string {
  return parsePhone(input).e164;
}

/** Format a mobile number for display. Throws if invalid. */
export function formatPhone(input: string, opts: FormatPhoneOptions = {}): string {
  const { national, e164 } = parsePhone(input);
  const style = opts.style ?? "national";
  let out: string;
  if (style === "national") out = `${national.slice(0, 5)}-${national.slice(5)}`;
  else if (style === "international") out = `+880 ${national.slice(1, 5)}-${national.slice(5)}`;
  else if (style === "e164") out = e164;
  else throw new RangeError(`Unknown style "${String(style)}"`);
  return opts.digits === "bn" ? toBanglaDigits(out) : out;
}
