import { toEnglishDigits } from "./digits.js";
import { fromWords } from "./fromwords.js";
import { toTaka } from "./words.js";

export type VerifyStatus = "match" | "mismatch" | "unreadable";

export interface VerifyResult {
  status: VerifyStatus;
  /** Value read from the figure, as a plain decimal with two places. */
  figureValue?: string;
  /** Value read from the words, as a plain decimal with two places. */
  wordsValue?: string;
  /** The cheque-style words that the figure should have. */
  expectedWords?: string;
  /** Why the pair is unreadable or mismatched. */
  reason?: string;
}

const CURRENCY = /(?:৳|Tk\.?|BDT|টাকা|\/=|\/-)/gi;
// Commas must be Western (1,234,567) or lakh (12,34,567) grouping, never arbitrary.
const GROUPING = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/;

type Cents = { cents: bigint; value: string };
type Failure = { error: string };

function centsToString(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const fraction = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${abs / 100n}.${fraction}`;
}

function readFigure(raw: string): Cents | Failure {
  const cleaned = toEnglishDigits(raw.normalize("NFC"))
    .replace(CURRENCY, " ")
    .trim();
  if (!cleaned) return { error: "No figure found" };
  // Spaces may stand after the sign, never between digits: "1 BDT 2" is not twelve.
  const match = /^([+-])?\s*(\d[\d,]*)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return { error: `Cannot read the figure "${raw.trim()}"` };
  const integerText = match[2] as string;
  if (integerText.includes(",") && !GROUPING.test(integerText)) {
    return { error: `Cannot read the figure "${raw.trim()}": bad comma grouping` };
  }
  const fraction = match[3] ?? "";
  if (fraction.length > 2) return { error: "The figure has more than two decimal places" };
  const sign = match[1] === "-" ? -1n : 1n;
  const cents =
    sign * (BigInt(integerText.replace(/,/g, "")) * 100n + BigInt((fraction + "00").slice(0, 2)));
  return { cents, value: centsToString(cents) };
}

function decimalToCents(value: string): bigint | null {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return null;
  const fraction = match[3] ?? "";
  if (fraction.length > 2) return null;
  const cents = BigInt(match[2] as string) * 100n + BigInt((fraction + "00").slice(0, 2));
  return match[1] === "-" ? -cents : cents;
}

function readWords(raw: string): Cents | Failure {
  if (!raw.trim()) return { error: "No words found" };
  try {
    const parsed = fromWords(raw);
    const cents = decimalToCents(parsed.value);
    if (cents === null) return { error: "The words have more than two decimal places" };
    return { cents, value: centsToString(cents) };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

function isFailure(result: Cents | Failure): result is Failure {
  return "error" in result;
}

/**
 * Check that the Bangla words for an amount match the figure.
 *
 * The figure may carry ৳, Tk, BDT, টাকা, /= or /-, and Bangla or English digits.
 * Comparison is exact integer poisha with bigint; nothing is rounded. A figure with
 * more than two decimal places is unreadable, and unreadable words are never reported
 * as a mismatch. Bad user text never throws.
 *
 * @example verifyAmount("৳1,250.50", "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র").status
 * // "match"
 */
export function verifyAmount(figure: string, words: string): VerifyResult {
  try {
    const figureText = typeof figure === "string" ? figure : String(figure ?? "");
    const wordsText = typeof words === "string" ? words : String(words ?? "");

    const readFigureResult = readFigure(figureText);
    if (isFailure(readFigureResult))
      return { status: "unreadable", reason: readFigureResult.error };

    const readWordsResult = readWords(wordsText);
    if (isFailure(readWordsResult)) {
      return {
        status: "unreadable",
        figureValue: readFigureResult.value,
        reason: readWordsResult.error,
      };
    }

    const expectedWords = toTaka(readFigureResult.value);
    if (readFigureResult.cents === readWordsResult.cents) {
      return {
        status: "match",
        figureValue: readFigureResult.value,
        wordsValue: readWordsResult.value,
        expectedWords,
      };
    }
    return {
      status: "mismatch",
      figureValue: readFigureResult.value,
      wordsValue: readWordsResult.value,
      expectedWords,
      reason: `The figure is ${readFigureResult.value} but the words say ${readWordsResult.value}`,
    };
  } catch (err) {
    return { status: "unreadable", reason: (err as Error).message };
  }
}
