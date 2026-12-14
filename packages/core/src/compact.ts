import { toBanglaDigits } from "./digits.js";
import { formatLakh } from "./format.js";
import { parseNumeric, type NumericInput } from "./parse.js";

export interface CompactNumberOptions {
  /** Maximum decimals, trailing zeros dropped. Default 1. */
  fractionDigits?: number;
  /** Output digits. Default bn. */
  digits?: "bn" | "en";
  /** Unit words: bn (হাজার, লক্ষ, কোটি, default) or en (thousand, lakh, crore). */
  units?: "bn" | "en";
  /** Bangla word for 100,000. Default লক্ষ. */
  lakh?: "লক্ষ" | "লাখ";
}

const STEPS: [size: bigint, bn: string, en: string][] = [
  [10_000_000n, "কোটি", "crore"],
  [100_000n, "লক্ষ", "lakh"],
  [1_000n, "হাজার", "thousand"],
];

/**
 * Shorten a number with হাজার, লক্ষ and কোটি for dashboards, prices and counts.
 * Rounds half up; numbers under 1,000 are returned as they are.
 *
 * @example compactNumber(12500000) // "১.৩ কোটি"
 * @example compactNumber(1250000, { fractionDigits: 2 }) // "১২.৫ লক্ষ"
 * @example compactNumber(50000, { digits: "en", units: "en" }) // "50 thousand"
 */
export function compactNumber(input: NumericInput, opts: CompactNumberOptions = {}): string {
  const fd = opts.fractionDigits ?? 1;
  if (!Number.isInteger(fd) || fd < 0 || fd > 6) {
    throw new RangeError("fractionDigits must be an integer from 0 to 6");
  }
  const { negative, integer } = parseNumeric(input);
  const digits = opts.digits ?? "bn";
  if (integer < 1_000n) return formatLakh(input, { digits });
  const scale = 10n ** BigInt(fd);
  let i = STEPS.findIndex(([size]) => integer >= size);
  // Round, then move up a unit if rounding reached it (99,999 -> 1 লক্ষ, not 100 হাজার).
  const round = (size: bigint) => (integer * scale * 2n + size) / (size * 2n);
  let scaled = round(STEPS[i]![0]);
  while (i > 0 && scaled >= (STEPS[i - 1]![0] / STEPS[i]![0]) * scale) {
    i -= 1;
    scaled = round(STEPS[i]![0]);
  }
  const whole = scaled / scale;
  const frac = (scaled % scale).toString().padStart(fd, "0").replace(/0+$/, "");
  let num = formatLakh(whole) + (frac ? `.${frac}` : "");
  if (negative) num = `-${num}`;
  if (digits === "bn") num = toBanglaDigits(num);
  const [, bn, en] = STEPS[i]!;
  const unit = opts.units === "en" ? en : bn === "লক্ষ" ? (opts.lakh ?? "লক্ষ") : bn;
  return `${num} ${unit}`;
}
