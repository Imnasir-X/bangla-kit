// Character classes for Bangla (Unicode block U+0980 to U+09FF). Not exported from the package.

export const HASANTA = "\u09CD";
export const NUKTA = "\u09BC";
export const ZWJ = "\u200D";
export const ZWNJ = "\u200C";
export const RA = "\u09B0";
export const YA = "\u09AF";
export const TA = "\u09A4";
export const KHANDA_TA = "\u09CE";
export const DARI = "\u0964";

const range = (from: number, to: number): string[] => {
  const out: string[] = [];
  for (let c = from; c <= to; c++) out.push(String.fromCharCode(c));
  return out;
};

/** Consonants ক to হ (assigned code points only), plus the precomposed ড় ঢ় য় and ৎ. */
export const CONSONANTS: ReadonlySet<string> = new Set([
  ...range(0x0995, 0x09a8),
  ...range(0x09aa, 0x09b0),
  "\u09B2",
  ...range(0x09b6, 0x09b9),
  "\u09DC",
  "\u09DD",
  "\u09DF",
  KHANDA_TA,
]);

/** Independent vowels অ to ঔ (ঌ included). */
export const INDEP_VOWELS: ReadonlySet<string> = new Set([
  ...range(0x0985, 0x098c),
  "\u098F",
  "\u0990",
  "\u0993",
  "\u0994",
  "\u09E0",
  "\u09E1",
]);

/** Vowel signs written before the consonant: ি ে ৈ. */
export const PREBASE_KARS: ReadonlySet<string> = new Set(["\u09BF", "\u09C7", "\u09C8"]);
/** Vowel signs written after: া ী ু ূ ৃ ৄ ৗ. */
export const POST_KARS: ReadonlySet<string> = new Set([
  "\u09BE",
  "\u09C0",
  "\u09C1",
  "\u09C2",
  "\u09C3",
  "\u09C4",
  "\u09D7",
]);
/** ো and ৌ: written on both sides of the consonant. */
export const SPLIT_KARS: ReadonlySet<string> = new Set(["\u09CB", "\u09CC"]);
/** ঁ ং ঃ */
export const MODIFIERS: ReadonlySet<string> = new Set(["\u0981", "\u0982", "\u0983"]);

export const isConsonant = (c: string | undefined): boolean => c !== undefined && CONSONANTS.has(c);
export const isIndepVowel = (c: string | undefined): boolean =>
  c !== undefined && INDEP_VOWELS.has(c);
export const isKar = (c: string | undefined): boolean =>
  c !== undefined && (PREBASE_KARS.has(c) || POST_KARS.has(c) || SPLIT_KARS.has(c));
export const isModifier = (c: string | undefined): boolean => c !== undefined && MODIFIERS.has(c);
export const isBnDigit = (c: string | undefined): boolean =>
  c !== undefined && c >= "\u09E6" && c <= "\u09EF";

/** Bangla letters and signs that can sit inside a word (not digits, danda or currency signs). */
export const isBnWordChar = (c: string | undefined): boolean =>
  c !== undefined &&
  ((c >= "\u0981" && c <= "\u09E3") || c === "\u09F0" || c === "\u09F1" || c === "\u09FC");

/** Any code unit in the Bangla block. */
export const isInBnBlock = (c: string | undefined): boolean =>
  c !== undefined && c >= "\u0980" && c <= "\u09FF";

/** Characters that are invisible and never wanted in Bangla text. Joiners are handled separately. */
export const INVISIBLE_CHARS: ReadonlySet<string> = new Set([
  "\u200B",
  "\u2060",
  "\uFEFF",
  "\u00AD",
  "\u180E",
  "\u034F",
]);
export const BIDI_CHARS: ReadonlySet<string> = new Set([
  "\u200E",
  "\u200F",
  ...range(0x202a, 0x202e),
  ...range(0x2066, 0x2069),
]);
export const NBSP_CHARS: ReadonlySet<string> = new Set(["\u00A0", "\u202F"]);
