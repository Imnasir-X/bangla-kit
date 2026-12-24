// The upazilas of Bangladesh, for address forms. A separate entry, because the list is large.

import { findDistrict } from "./geo.js";
import { UPAZILA_ALIASES, UPAZILA_ROWS } from "./upazilas-data.js";

export interface Upazila {
  en: string;
  bn: string;
  /** English district name, as in DISTRICTS. */
  district: string;
  /** Older names and other spellings, accepted by findUpazila. */
  aliases: readonly string[];
}

/** The month this list was last checked. New upazilas are made from time to time. */
export const UPAZILAS_AS_OF = "2026-07";

const key = (s: string): string =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/\b(?:upazila|upazilla|thana)\b|উপজেলা|থানা/g, "")
    .replace(/[\s'’.-]/g, "");

/** Every upazila, sorted by district and then by English name. City thanas are not included. */
export const UPAZILAS: readonly Upazila[] = Object.freeze(
  Object.entries(UPAZILA_ROWS).flatMap(([district, row]) =>
    row.split(",").map((pair): Upazila => {
      const [en, bn] = pair.split("=") as [string, string];
      const known = UPAZILA_ALIASES.find(([d, name]) => d === district && name === en);
      return { en, bn, district, aliases: known ? known.slice(2) : [] };
    }),
  ),
);

/** The upazilas of a district, given by any name findDistrict accepts. Throws if it is unknown. */
export function upazilasOf(district: string): Upazila[] {
  const found = findDistrict(district);
  if (!found) throw new RangeError(`Unknown district "${district}"`);
  return UPAZILAS.filter((u) => u.district === found.en);
}

/**
 * Find upazilas by English name, Bangla name or an old name. Several districts have an upazila with
 * the same name (Shibganj, Kaliganj), so the result is a list. Give the district to narrow it.
 *
 * @example findUpazila("ইন্দুরকানী")[0].en // "Zianagar"
 */
export function findUpazila(name: string, district?: string): Upazila[] {
  if (typeof name !== "string") throw new TypeError("findUpazila expects a string");
  const wanted = key(name);
  return (district === undefined ? UPAZILAS : upazilasOf(district)).filter((u) =>
    [u.en, u.bn, ...u.aliases].some((n) => key(n) === wanted),
  );
}
