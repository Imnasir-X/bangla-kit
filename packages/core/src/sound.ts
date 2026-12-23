import { normalizeBangla } from "./health.js";

const HASANTA = "\u09CD";

const BN_LETTERS: Readonly<Record<string, string>> = {
  ...{ ক: "k", খ: "k", গ: "g", ঘ: "g", ঙ: "ng", চ: "s", ছ: "s", জ: "j", ঝ: "j", ঞ: "n" },
  ...{ ট: "t", ঠ: "t", ড: "d", ঢ: "d", ণ: "n", ত: "t", থ: "t", দ: "d", ধ: "d", ন: "n" },
  ...{ প: "p", ফ: "f", ব: "b", ভ: "b", ম: "m", য: "j", র: "r", ল: "l", শ: "s", ষ: "s" },
  ...{ স: "s", হ: "h", ড়: "r", ঢ়: "r", য়: "i", ৎ: "t", "\u0982": "ng" },
};
const BN_VOWELS: Readonly<Record<string, string>> = {
  ...{ অ: "o", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou" },
  ...{ "\u09BE": "a", "\u09BF": "i", "\u09C0": "i", "\u09C1": "u", "\u09C2": "u", "\u09C3": "ri" },
  ...{ "\u09C7": "e", "\u09C8": "oi", "\u09CB": "o", "\u09CC": "ou" },
};
const LATIN: readonly (readonly [RegExp, string])[] = [
  [/ck/g, "k"],
  [/ph/g, "f"],
  [/([kgtdbj])h/g, "$1"],
  [/(c+|s)h+/g, "s"],
  [/c(?=[eiy])/g, "s"],
  [/[cq]/g, "k"],
  [/x/g, "ks"],
  [/z/g, "j"],
  [/v/g, "b"],
  [/ee/g, "i"],
  [/oo/g, "u"],
  [/w/g, "o"],
  [/y/g, "i"],
];

function banglaSound(word: string): string {
  let out = "";
  for (let i = 0; i < word.length; i++) {
    let c = word[i] as string;
    if (word[i + 1] === "\u09BC") {
      c = (c + word[++i]).normalize("NFC");
      c = { "\u09A1\u09BC": "ড়", "\u09A2\u09BC": "ঢ়", "\u09AF\u09BC": "য়" }[c] ?? c;
    }
    const vowel = BN_VOWELS[c];
    if (vowel !== undefined) {
      out += vowel;
      continue;
    }
    // ্য and ্ব under a letter are hardly heard.
    const joined = word[i - 1] === HASANTA;
    if (!(joined && (c === "য" || (c === "ব" && word[i - 2] !== "ম")))) out += LETTER(c);
    const next = word[i + 1];
    // The vowel nobody writes: নগদ is nogod.
    if (next !== undefined && LETTER(c) !== "" && LETTER(next) !== "" && c !== "\u0982") out += "o";
  }
  return out;
}
const LETTER = (c: string): string =>
  BN_LETTERS[c] ?? BN_LETTERS[c.normalize("NFD")] ?? BN_LETTERS[c.normalize("NFC")] ?? "";

/**
 * How a word sounds, in rough letters, so that spellings of one word meet: "ছে", "che", "se" and
 * "ce" are all "se". Bangla script and Bangla typed in English letters give the same kind of key.
 * It is made for comparing, not for reading.
 *
 * @example soundKey("টাকা") === soundKey("taka") // true
 */
export function soundKey(word: string): string {
  if (typeof word !== "string") throw new TypeError("soundKey expects a string");
  let out = "";
  for (const part of normalizeBangla(word)
    .toLowerCase()
    .match(/[\u0980-\u09FF]+|[a-z]+/g) ?? [])
    out += /[a-z]/.test(part)
      ? LATIN.reduce((s, [from, to]) => s.replace(from, to), part)
      : banglaSound(part);
  return out.replace(/(.)\1+/g, "$1");
}

const isVowel = (c: string): boolean => "aeiou".includes(c);
const drop = (c: string): number => (c === "o" ? 0.25 : isVowel(c) || c === "h" ? 0.4 : 1);

/** How far apart two sound keys are. A vowel counts less than a consonant. */
export function soundDistance(a: string, b: string): number {
  let row = [0];
  for (const c of b) row.push((row[row.length - 1] as number) + drop(c));
  for (const x of a) {
    const next = [(row[0] as number) + drop(x)];
    for (let j = 1; j <= b.length; j++) {
      const y = b[j - 1] as string;
      const swap = x === y ? 0 : isVowel(x) && isVowel(y) ? 0.4 : 1;
      next.push(
        Math.min(
          (row[j - 1] as number) + swap,
          (row[j] as number) + drop(x),
          (next[j - 1] as number) + drop(y),
        ),
      );
    }
    row = next;
  }
  return row[b.length] as number;
}

const consonants = (key: string): number => [...key].filter((c) => !isVowel(c) && c !== "h").length;

/** The distance at which two words still count as one. Short words must agree more. */
export const soundLimit = (key: string): number =>
  [0, 0, 0.25, 0.8, 1, 1.3][consonants(key)] ?? 1.6;
