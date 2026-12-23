import { toEnglishDigits } from "./digits.js";

export type NumericInput = number | bigint | string;

export interface ParsedNumber {
  negative: boolean;
  integer: bigint;
  /** Fraction digits exactly as written, without the dot. Empty when none. */
  fraction: string;
}

const NUMERIC = /^([+-])?(\d+)(?:\.(\d+))?$/;
// Commas are allowed only as Western (1,234,567) or lakh (12,34,567) grouping.
const GROUPING = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/;

function stripGrouping(text: string, original: string): string {
  if (!text.includes(",")) return text;
  const signless = text.replace(/^[+-]/, "");
  const [integer = "", ...rest] = signless.split(".");
  if (rest.join("").includes(",") || !GROUPING.test(integer)) {
    throw new TypeError(`Not a valid number: "${original}"`);
  }
  return text.replace(/,/g, "");
}

/**
 * Parse a number, bigint or numeric string (ASCII or Bangla digits, commas allowed)
 * into an exact sign, integer part and fraction digits. Throws on anything else.
 */
export function parseNumeric(input: NumericInput): ParsedNumber {
  if (typeof input === "bigint") {
    return { negative: input < 0n, integer: input < 0n ? -input : input, fraction: "" };
  }
  let text: string;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) throw new RangeError("Number must be finite");
    if (Number.isInteger(input)) {
      if (!Number.isSafeInteger(input)) {
        throw new RangeError("Integer is beyond Number.MAX_SAFE_INTEGER, pass a bigint or string");
      }
      text = String(input);
    } else {
      text = String(input);
      if (/e/i.test(text)) {
        throw new RangeError("Number is too small or large to read exactly, pass a string");
      }
    }
    if (Object.is(input, -0)) text = "0";
  } else if (typeof input === "string") {
    text = stripGrouping(toEnglishDigits(input.trim()), input);
  } else {
    throw new TypeError("Expected a number, bigint or numeric string");
  }
  const m = NUMERIC.exec(text);
  if (!m) throw new TypeError(`Not a valid number: "${String(input)}"`);
  const integer = BigInt(m[2] as string);
  const fraction = m[3] ?? "";
  const isZero = integer === 0n && /^0*$/.test(fraction);
  return { negative: m[1] === "-" && !isZero, integer, fraction };
}
