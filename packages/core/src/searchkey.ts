import { normalizeBangla } from "./health.js";

export interface SearchKeyOptions {
  /**
   * Also treat commonly confused letters as equal, for fuzzy matching and de-duplication:
   * ই/ঈ, উ/ঊ, ি/ী, ু/ূ, ন/ণ, শ/ষ/স, জ/য, ড়/ঢ়, ত/ৎ, ং/ঙ, and drop ঁ and a final hasanta.
   * Different words can then share a key. Default false.
   */
  loose?: boolean;
}

/** The folds applied by `loose`. Each pair is [from, to]; "" removes the letter. */
export const LOOSE_FOLDS: readonly (readonly [string, string])[] = [
  ["\u09C0", "\u09BF"], // ী -> ি
  ["\u09C2", "\u09C1"], // ূ -> ু
  ["\u0988", "\u0987"], // ঈ -> ই
  ["\u098A", "\u0989"], // ঊ -> উ
  ["\u09A3", "\u09A8"], // ণ -> ন
  ["\u09B7", "\u09B6"], // ষ -> শ
  ["\u09B8", "\u09B6"], // স -> শ
  ["\u09A2\u09BC", "\u09A1\u09BC"], // ঢ় -> ড়
  ["\u09CE", "\u09A4"], // ৎ -> ত
  ["\u0999", "\u0982"], // ঙ -> ং
  ["\u0981", ""], // ঁ removed
];

/**
 * A comparison key for searching and de-duplicating Bangla text: the text is repaired with
 * normalizeBangla, joiners and punctuation are removed, case is folded, digits become ASCII and
 * spaces are collapsed. Two strings that look the same always have the same key, whatever invisible
 * characters or code point order they were typed with.
 *
 * @example banglaSearchKey("বাড়ি\u200B") === banglaSearchKey("বাড়ি") // true
 */
export function banglaSearchKey(input: string, opts: SearchKeyOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("banglaSearchKey expects a string");
  // Repair can expose a second problem in badly broken text, so repeat until nothing changes.
  // That makes the key stable: the key of a key is the key itself.
  let s = input;
  for (let round = 0; round < 5; round++) {
    const next = keyOnce(s, opts.loose === true);
    if (next === s) break;
    s = next;
  }
  return s;
}

function keyOnce(input: string, loose: boolean): string {
  // Joiners go first (so what they separated is repaired as one sequence) and again after, because
  // repairing a word-initial র্য puts one back.
  const noJoiners = (t: string) => t.replace(/[\u200C\u200D]/g, "");
  let s = noJoiners(normalizeBangla(noJoiners(input), { digits: "en" }))
    .toLowerCase()
    .normalize("NFC")
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (loose) {
    // য without a nukta is the letter য, not য়.
    s = s.replace(/\u09AF(?!\u09BC)/g, "\u099C");
    for (const [from, to] of LOOSE_FOLDS) s = s.split(from).join(to);
    s = s.replace(/\u09CD(?=\s|$)/g, "");
    // Folding can leave a vowel sign out of place (ী at the start of a word becomes ি).
    s = normalizeBangla(s).replace(/\s+/g, " ").trim();
  }
  return s;
}

// Dictionary order. Earlier means sorts first.
const ORDER: string[] = [
  ..."\u0981\u0982\u0983", // ঁ ং ঃ
  ..."অআইঈউঊঋএঐওঔ",
  ...[
    "ক",
    "খ",
    "গ",
    "ঘ",
    "ঙ",
    "চ",
    "ছ",
    "জ",
    "ঝ",
    "ঞ",
    "ট",
    "ঠ",
    "ড",
    "ড়",
    "ঢ",
    "ঢ়",
    "ণ",
    "ত",
    "ৎ",
    "থ",
    "দ",
    "ধ",
    "ন",
    "প",
    "ফ",
    "ব",
    "ভ",
    "ম",
    "য",
    "য়",
    "র",
    "ল",
    "শ",
    "ষ",
    "স",
    "হ",
  ],
  ..."\u09BE\u09BF\u09C0\u09C1\u09C2\u09C3\u09C7\u09C8\u09CB\u09CC", // া ি ী ু ূ ৃ ে ৈ ো ৌ
  "\u09CD", // ্
  ..."০১২৩৪৫৬৭৮৯",
];
const WEIGHT = new Map<string, number>(ORDER.map((c, i) => [c, i + 1]));
const REST = 0x7f00;

/**
 * A string that sorts in Bangla dictionary order when compared with < and >, the same in every
 * browser and Node version: ঁ ং ঃ, then vowels, then consonants (ড় after ড, য় after য, ৎ after ত),
 * then vowel signs, then conjuncts. Text in other scripts sorts after Bangla.
 */
export function banglaSortKey(input: string): string {
  if (typeof input !== "string") throw new TypeError("banglaSortKey expects a string");
  const base = banglaSearchKey(input);
  let key = "";
  for (let i = 0; i < base.length; i++) {
    let c = base[i] as string;
    if (base[i + 1] === "\u09BC" && WEIGHT.has(c + "\u09BC")) {
      c += "\u09BC";
      i++;
    }
    const w = WEIGHT.get(c);
    key +=
      w !== undefined ? String.fromCharCode(0x100 + w) : String.fromCharCode(REST, c.charCodeAt(0));
  }
  return key + "\u0001" + input.normalize("NFC");
}

/** Compare two strings in Bangla dictionary order. Use with Array.prototype.sort. */
export function compareBangla(a: string, b: string): number {
  const ka = banglaSortKey(a);
  const kb = banglaSortKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}
