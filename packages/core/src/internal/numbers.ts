import { WORDS_0_99 } from "../data.js";
import type { FigureKind } from "../figures.js";
import { WORD_VARIANTS } from "../variants.js";
import { MONTHS } from "./months.js";
import { add, make, mul, q, toDecimal } from "./rational.js";
import type { Q } from "./rational.js";

export const nfc = (s: string): string => s.normalize("NFC");
export const SMALL = new Map<string, number>();
WORDS_0_99.forEach((w, i) => SMALL.set(nfc(w), i));
for (const [w, n] of Object.entries(WORD_VARIANTS)) SMALL.set(nfc(w), n);
const ENGLISH =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
ENGLISH.forEach((w, i) => SMALL.set(w, i));
"twenty thirty forty fifty sixty seventy eighty ninety"
  .split(" ")
  .forEach((w, i) => SMALL.set(w, (i + 2) * 10));

export const list = (words: string): string[] => words.split(" ").map(nfc);
export const HUNDRED = new Set(list("শত শো শ শতো hundred"));
export const SCALE = new Map<string, bigint>([
  ...list("হাজার thousand k hajar").map((w) => [w, 1_000n] as const),
  ...list("লক্ষ লাখ lakh lakhs lac lacs").map((w) => [w, 100_000n] as const),
  ...list("million মিলিয়ন").map((w) => [w, 1_000_000n] as const),
  ...list("কোটি crore crores koti").map((w) => [w, 10_000_000n] as const),
  ...list("billion বিলিয়ন").map((w) => [w, 1_000_000_000n] as const),
]);
export const PART = new Map([
  [nfc("সাড়ে"), make(1n, 2n)],
  [nfc("সোয়া"), make(1n, 4n)],
  [nfc("সওয়া"), make(1n, 4n)],
  [nfc("পৌনে"), make(-1n, 4n)],
]);
export const MIXED = new Map([
  [nfc("দেড়"), make(3n, 2n)],
  [nfc("আড়াই"), make(5n, 2n)],
  [nfc("আধা"), make(1n, 2n)],
]);
const POINT = new Set(list("দশমিক পয়েন্ট point"));
/** Units, by how the word starts, since Bangla puts endings on: টাকায়, দিনের. */
const UNITS: readonly (readonly [string, FigureKind])[] = [
  ...list("টাকা taka tk bdt ৳").map((w) => [w, "money"] as const),
  ...list("% শতাংশ পার্সেন্ট percent").map((w) => [w, "percent"] as const),
  ...list("দিন day din").map((w) => [w, "day"] as const),
  ...list("মাস month mas").map((w) => [w, "month"] as const),
  ...list("বছর year bochor").map((w) => [w, "year"] as const),
  ...list("ঘণ্টা ঘন্টা hour ghonta").map((w) => [w, "hour"] as const),
  ...list("মিনিট minute").map((w) => [w, "minute"] as const),
  ...list("জিবি এমবি gb mb").map((w) => [w, "data"] as const),
];
/** Words that make a small number word a count: নয়জন is nine people, নয় alone is "not". */
export const COUNTED = list(
  "জন জনের জনকে টি টা টির টার টায় খানা বার গুণ people customers persons",
);
export const unitOf = (word: string | undefined): FigureKind | undefined =>
  word === undefined
    ? undefined
    : UNITS.find(([w]) => (w.length < 3 ? word === w : word.startsWith(w)))?.[1];

export const MONTH_WORD = `(${MONTHS.join("|")})[a-z]*`;

export type Word = { text: string; from: number; to: number };

const SCALE_WORDS = new Set([...HUNDRED, ...SCALE.keys()]);
const VAGUE = new RegExp(`^(?:${list("কয়েক বহু অনেক শত several many few").join("|")})`);
/** বার বার is "again and again", though বার alone is also a spelling of twelve. */
const AGAIN = nfc("বার");
/** সোয়া and পৌনে can stand before লাখ with no number between. সাড়ে cannot. */
const lone = (part: Q): boolean => part.d === 4n;

/** Read one number that starts at word i. Null when there is none. */
export function numberAt(
  words: readonly Word[],
  i: number,
): { value: Q; end: number; sure: boolean } | null {
  let total: Q = make(0n, 1n);
  let now: Q | null = null;
  let part: Q | null = null;
  let room = 1n; // what a small word may still be added to: 20 has room for 1-9, 200 for 1-99
  let last: bigint | null = null;
  let sure = false;
  let start = i; // where the number after the last scale began
  let j = i;
  for (; j < words.length; j++) {
    const { text, from } = words[j] as Word;
    // A line break or a comma ends a number.
    if (j > i && from - (words[j - 1] as Word).to > 1) break;
    // হাজার হাজার মানুষ says "many", not a number.
    if (j === i && (SCALE_WORDS.has(text) || text === AGAIN))
      if (words[j + 1]?.text === text || words[j - 1]?.text === text) return null;
    // কয়েক হাজার টাকা is a few thousand.
    if (j === i && SCALE_WORDS.has(text) && VAGUE.test(words[j - 1]?.text ?? "")) return null;
    const small = SMALL.get(text);
    const mixed = MIXED.get(text);
    if (/^\d/.test(text)) {
      if (now) break;
      now = add(q(text), part ?? make(0n, 1n));
      part = null;
      room = 1n;
      sure = true;
    } else if (small !== undefined) {
      if (now && !(BigInt(small) < room && small > 0)) break;
      now = add(add(now ?? make(0n, 1n), make(BigInt(small), 1n)), part ?? make(0n, 1n));
      part = null;
      room = /[a-z]/.test(text) && small >= 20 ? 10n : 1n;
    } else if (mixed) {
      if (now) break;
      now = mixed;
      room = 1n;
    } else if (PART.has(text)) {
      if (now) break;
      part = PART.get(text) as Q;
    } else if (HUNDRED.has(text)) {
      if (room === 100n) break;
      if (part && !lone(part)) return null;
      now = mul(now ?? add(make(1n, 1n), part ?? make(0n, 1n)), make(100n, 1n));
      part = null;
      sure ||= j > i;
      room = 100n;
    } else if (SCALE.has(text)) {
      const scale = SCALE.get(text) as bigint;
      if (part && !lone(part)) return null;
      const times = now ?? add(make(1n, 1n), part ?? make(0n, 1n)); // সোয়া লাখ is 1.25 lakh
      part = null;
      if (last !== null && scale >= last) {
        if (now) return { value: total, end: start, sure }; // "5 lakh 20 crore" is two numbers
        if (scale === last) break;
        total = mul(total, make(scale, 1n)); // এক হাজার কোটি
      } else total = add(total, mul(times, make(scale, 1n)));
      sure ||= j > i;
      last = scale;
      start = j + 1;
      now = null;
      room = 1n;
    } else if (POINT.has(text) && now) {
      let digits = "";
      let k = j + 1;
      for (; (SMALL.get(words[k]?.text ?? "") ?? 10) < 10; k++)
        digits += SMALL.get(words[k]?.text ?? "");
      if (digits === "") break;
      now = add(now, q(`0.${digits}`));
      sure = true;
      j = k - 1;
      room = 1n;
    } else if (!(text === "and" && room === 100n && SMALL.has(words[j + 1]?.text ?? ""))) break;
  }
  if (j === i || (!now && last === null)) return null;
  return { value: now ? add(total, now) : total, end: j, sure };
}

/** In full: a denominator 2^a * 5^b needs no more decimal places than it has bits. */
export const plainOf = (v: Q): string => toDecimal(v, v.d.toString(2).length);

/** Words, with a number and what is glued to it kept apart: ৫০০টাকা, দুইশত, নয়জন. */
export function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(
    /\d+(?:,\d{2,3})*(?:\.\d+)?|%|৳|[a-z]+|[\u0980-\u09E3\u09F0\u09F1\u09F4-\u09FF]+/g,
  )) {
    let from = m.index;
    let word = m[0];
    const push = (w: string): void => {
      out.push({ text: /^\d/.test(w) ? w.replace(/,/g, "") : w, from, to: from + w.length });
      from += w.length;
      word = word.slice(w.length);
    };
    if (/^[\u0980-\u09FF]/.test(word) && !SMALL.has(word) && !SCALE.has(word)) {
      const tails = [...HUNDRED, ...COUNTED, ...UNITS.map(([w]) => w)];
      for (let n = Math.min(word.length - 1, 16); n > 1; n--)
        if (
          (SMALL.has(word.slice(0, n)) || MIXED.has(word.slice(0, n))) &&
          tails.some((t) => (t.length > 2 ? word.slice(n).startsWith(t) : word.slice(n) === t))
        ) {
          push(word.slice(0, n));
          break;
        }
    }
    push(word);
  }
  return out;
}
