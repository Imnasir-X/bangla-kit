import { z } from "zod";
import { isValidPhone, normalizePhone, parsePhone } from "./phone.js";
import {
  isValidBin,
  isValidNid,
  isValidPostcode,
  isValidTin,
  isValidWalletNumber,
  normalizeWalletNumber,
  parseNid,
} from "./ids.js";
import { findDistrict } from "./geo.js";
import type { WalletProvider } from "./ids.js";
import { toEnglishDigits } from "./digits.js";

export interface BdPhoneSchemaOptions {
  /** Output format after validation. Default e164 (+8801712345678). */
  output?: "e164" | "national" | "raw";
  message?: string;
}

const digits = (s: string) => toEnglishDigits(s.trim()).replace(/[\s-]/g, "");

/** Bangladeshi mobile number. Accepts any common format, outputs E.164 by default. */
export function bdPhone(opts: BdPhoneSchemaOptions = {}) {
  const output = opts.output ?? "e164";
  return z
    .string()
    .refine(isValidPhone, { message: opts.message ?? "Enter a valid Bangladeshi mobile number" })
    .transform((s) =>
      output === "raw" ? s : output === "national" ? parsePhone(s).national : normalizePhone(s),
    );
}

/** National ID (10, 13 or 17 digits). Outputs the digits only. */
export function bdNid(message = "Enter a valid NID number (10, 13 or 17 digits)") {
  return z
    .string()
    .refine(isValidNid, { message })
    .transform((s) => (parseNid(s) as { digits: string }).digits);
}

/** e-TIN (12 digits). Outputs the digits only. */
export function bdTin(message = "Enter a valid 12-digit e-TIN") {
  return z.string().refine(isValidTin, { message }).transform(digits);
}

/** VAT BIN (9 digits). Outputs the digits only. */
export function bdBin(message = "Enter a valid 9-digit BIN") {
  return z.string().refine(isValidBin, { message }).transform(digits);
}

/** 4-digit postcode. Outputs English digits. */
export function bdPostcode(message = "Enter a valid 4-digit postcode") {
  return z.string().refine(isValidPostcode, { message }).transform(digits);
}

/** bKash, Nagad, Upay or Rocket account number. Outputs the digits only. */
export function bdWallet(provider: WalletProvider, message?: string) {
  return z
    .string()
    .refine((s) => isValidWalletNumber(s, provider), {
      message: message ?? `Enter a valid ${provider} account number`,
    })
    .transform((s) => normalizeWalletNumber(s, provider));
}

/** District name in English, Bangla or an old spelling. Outputs the official English name. */
export function bdDistrict(message = "Enter a valid district of Bangladesh") {
  return z
    .string()
    .refine((s) => findDistrict(s) !== undefined, { message })
    .transform((s) => (findDistrict(s) as { en: string }).en);
}
