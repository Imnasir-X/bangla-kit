import { toEnglishDigits } from "./digits.js";
import { isValidPhone, parsePhone } from "./phone.js";

// These are format checks only. None of these numbers has a public checksum, so a
// well-formed number may still not exist. Verify against the issuing authority when it matters.

function digitsOnly(input: unknown): string | null {
  if (typeof input !== "string" && typeof input !== "number") return null;
  const s = toEnglishDigits(String(input).trim()).replace(/[\s-]/g, "");
  return /^\d+$/.test(s) ? s : null;
}

export interface NidInfo {
  /** The NID digits, separators removed. */
  digits: string;
  /** smart: 10-digit smart card. old: 13-digit. old-with-year: 17 digits, birth year then the 13. */
  kind: "smart" | "old" | "old-with-year";
  /** Birth year, only for the 17-digit form. */
  birthYear?: number;
}

/**
 * Check the format of a Bangladesh National ID number: 10 digits (smart card),
 * 13 digits (old), or 17 digits (birth year followed by the 13). Bangla digits,
 * spaces and hyphens are accepted. Returns null if the format is wrong.
 */
export function parseNid(input: unknown): NidInfo | null {
  const d = digitsOnly(input);
  if (!d) return null;
  if (d.length === 10) return { digits: d, kind: "smart" };
  if (d.length === 13) return { digits: d, kind: "old" };
  if (d.length === 17) {
    const birthYear = Number(d.slice(0, 4));
    if (birthYear < 1900 || birthYear > new Date().getFullYear()) return null;
    return { digits: d, kind: "old-with-year", birthYear };
  }
  return null;
}

/** True if the input has the format of a Bangladesh NID (10, 13 or 17 digits). */
export function isValidNid(input: unknown): boolean {
  return parseNid(input) !== null;
}

/** True if the input has the format of an e-TIN (12 digits). */
export function isValidTin(input: unknown): boolean {
  return digitsOnly(input)?.length === 12;
}

/** True if the input has the format of a VAT Business Identification Number (9 digits). */
export function isValidBin(input: unknown): boolean {
  return digitsOnly(input)?.length === 9;
}

/** True if the input is a 4-digit Bangladesh postcode (1000 to 9999). */
export function isValidPostcode(input: unknown): boolean {
  const d = digitsOnly(input);
  return d !== null && /^[1-9]\d{3}$/.test(d);
}

export type WalletProvider = "bkash" | "nagad" | "upay" | "rocket";

/**
 * True if the input looks like an account on a mobile financial service.
 * bKash, Nagad and Upay accounts are the mobile number itself. Rocket accounts are the
 * 11-digit mobile number followed by one more digit.
 */
export function isValidWalletNumber(input: unknown, provider: WalletProvider): boolean {
  if (provider === "bkash" || provider === "nagad" || provider === "upay") {
    return isValidPhone(input);
  }
  if (provider === "rocket") {
    const d = digitsOnly(input);
    return d !== null && d.length === 12 && isValidPhone(d.slice(0, 11));
  }
  throw new RangeError(`Unknown wallet provider "${String(provider)}"`);
}

/** Normalise a wallet account to its digits (bKash/Nagad/Upay: 11-digit mobile). Throws if invalid. */
export function normalizeWalletNumber(input: string, provider: WalletProvider): string {
  if (!isValidWalletNumber(input, provider)) {
    throw new TypeError(`Not a valid ${provider} account number: "${input}"`);
  }
  return provider === "rocket" ? (digitsOnly(input) as string) : parsePhone(input).national;
}
