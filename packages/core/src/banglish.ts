import { WORDS } from "./banglish-words.js";
import { BanglishSearch, LONGEST, oneLetter } from "./internal/banglish-search.js";
import {
  ENGLISH_ENDINGS,
  BANGLA_ONLY,
  ENGLISH_ONLY,
  ENGLISH_WORDS,
  SHORT_FORMS,
  spokenWords,
} from "./packs/banglish.js";
import { toBanglaDigits } from "./digits.js";

export interface BanglishOptions {
  /** Your own words, such as names and products: `{ robi: "রবি" }`. They win over everything else. */
  words?: Readonly<Record<string, string>>;
  /** "bangla" (default) writes balance as ব্যালেন্স. "keep" leaves common English words as they are. */
  english?: "bangla" | "keep";
  /** "keep" (default) leaves numbers as they are. "bangla" writes 50 as ৫০. */
  digits?: "keep" | "bangla";
  /** End a Bangla sentence with a dari instead of a full stop. Default true. */
  dari?: boolean;
  /**
   * Picks the words by the whole sentence instead of one at a time, which is right more often. Get one
   * from the package bangla-kit-banglish: `{ model: await loadBanglish() }`.
   */
  model?: BanglishModel;
}

/** A word of a sentence, as a model gets it. */
export interface BanglishModelWord {
  /** In small letters, without apostrophes. */
  roman: string;
  /** What it must become: one of your own words, or a name that is left in English. */
  fixed?: string;
  /** What it is in the short lists of chat forms and English words. */
  known?: string;
  /** What the word list of this package offers, the best first. A lower score is better. */
  options: readonly { word: string; score: number }[];
}

export interface BanglishReading {
  output: string;
  sure: boolean;
  others: readonly string[];
}

export interface BanglishModel {
  /** One reading for each word of a sentence, in the same order. */
  choose(words: readonly BanglishModelWord[]): readonly BanglishReading[];
}

export interface BanglishWord {
  /** The word as it was written. */
  input: string;
  /** What it became. */
  output: string;
  /** Where the word starts in the input. */
  index: number;
  /** False when another word is almost as likely, or the word is not known. A person should look. */
  sure: boolean;
  /** Other words it could be, the most likely first. */
  others: string[];
}

export interface BanglishResult {
  text: string;
  /** Every Banglish word that was read, in order. */
  words: BanglishWord[];
}

const CLEAR_LEAD = 1;
const CLEAR_SCORE = 4.5;
const CACHE = 50_000;

let search: BanglishSearch | null = null;
const cache = new Map<string, BanglishReading>();

/**
 * Every word of the built-in list, with ড়, ঢ় and য় as one letter each, and how rare it is: 0 is the
 * most common, and each step of 1 is about 2.7 times rarer.
 */
export function listedWords(): Map<string, number> {
  const ranks = new Map([...spokenWords()].map(([w, rank]) => [oneLetter(w), rank]));
  let word = "";
  for (const [, same, rest, rank] of WORDS.matchAll(/(\d)([^\dA-Z]+)([A-Z])/g)) {
    word = word.slice(0, Number(same)) + (rest as string);
    const value = ((rank as string).charCodeAt(0) - 65) / 1.8;
    ranks.set(word, Math.min(value, ranks.get(word) ?? value));
  }
  return ranks;
}

/** Unpack the word list. How it is packed is in scripts/build-banglish-words.mjs. */
function loadSearch(): BanglishSearch {
  const ranks = listedWords();
  const list = [...ranks.keys()].sort();
  return new BanglishSearch(
    list,
    list.map((w) => ranks.get(w) as number),
  );
}

/** A common English word, with or without a Bangla ending: network, networker, phoneta. */
function englishWord(word: string): string | undefined {
  const whole = ENGLISH_WORDS.get(word);
  if (whole !== undefined) return whole;
  for (const [end, bangla] of ENGLISH_ENDINGS) {
    if (!word.endsWith(end) || word.length - end.length < 3) continue;
    const stem = ENGLISH_WORDS.get(word.slice(0, -end.length));
    if (stem === undefined) continue;
    if (/[\u0995-\u09B9\u09DC-\u09DF]$/.test(stem)) {
      if (end !== "r") return stem + bangla;
    } else if (end === "e") return `${stem}তে`;
    else return stem + (end === "er" ? "র" : bangla);
  }
  return undefined;
}

/** Pleaseee and naaaa. */
const calm = (word: string): string => word.replace(/(.)\1{2,}/g, "$1");
const listed = (word: string): string | undefined =>
  (SHORT_FORMS.get(word) ?? englishWord(word))?.normalize("NFC");

const asked = new Map<string, BanglishModelWord>();

function forModel(word: string): BanglishModelWord {
  const old = asked.get(word);
  if (old !== undefined) return old;
  const roman = calm(word);
  search ??= loadSearch();
  const options = roman.length === 1 || roman.length > LONGEST ? [] : search.find(roman);
  const out = { roman, known: listed(roman), options };
  if (asked.size < 5000) asked.set(word, out);
  return out;
}

function read(word: string): BanglishReading {
  const plain = calm(word);
  const old = cache.get(plain);
  if (old !== undefined) return old;
  const known = listed(plain);
  let reading: BanglishReading;
  if (known !== undefined) reading = { output: known, sure: true, others: [] };
  else if (plain.length === 1 || plain.length > LONGEST)
    reading = { output: word, sure: false, others: [] };
  else {
    search ??= loadSearch();
    const [first, ...others] = search.find(plain);
    reading =
      first === undefined
        ? { output: word, sure: false, others: [] }
        : {
            output: first.word.normalize("NFC"),
            sure:
              first.how === "list" &&
              first.score <= CLEAR_SCORE &&
              (others[0]?.score ?? Infinity) - first.score >= CLEAR_LEAD,
            others: others.map((o) => o.word.normalize("NFC")),
          };
  }
  if (cache.size < CACHE) cache.set(plain, reading);
  return reading;
}

// Left alone: links, emails, @names, #tags, *121#, and codes such as TX9A8B.
const PIECES =
  /(?:https?:\/\/|www\.)\S+|(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]+)+|[@#][\w.]+|\*[\d*]+#|(?<![\w.-])(?:[\w-]{1,63}\.){1,5}(?:com|net|org|bd|io|app)\b(?:\/\S*)?|(\d+)(gb|mb|tk|taka|min|minute|ta|ti|er|e|te|din)\b|[A-Za-z]*\d[A-Za-z\d]*|[A-Za-z]+(?:['’][A-Za-z]+)*/gi;

const isEnglish = (sentence: string): boolean => {
  const words = sentence.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g) ?? [];
  const plain = new Set(words.filter((w) => ENGLISH_ONLY.has(w)));
  const all = words.filter((w) => ENGLISH_ONLY.has(w) || ENGLISH_WORDS.has(w));
  // "I need balance koto" is Banglish with English in it.
  if (words.some((w) => BANGLA_ONLY.has(w))) return false;
  return plain.size >= 2 && all.length >= words.length * 0.4;
};

/**
 * Turn Bangla typed in English letters into Bangla script: "taka kete nise keno" is
 * "টাকা কেটে নিছে কেন". It works from a word list and spelling rules, with no AI and no internet.
 *
 * One spelling can stand for two words, so every word says whether it is `sure` and what `others`
 * it could be. Bangla text, English sentences, links, emails and codes are left as they are.
 *
 * The first call takes about a quarter of a second, to unpack the word list.
 *
 * @example banglishToBangla("ami tomake bhalobashi").text // "আমি তোমাকে ভালোবাসি"
 */
export function banglishToBangla(text: string, opts: BanglishOptions = {}): BanglishResult {
  if (typeof text !== "string") throw new TypeError("banglishToBangla expects a string");
  const own = new Map(Object.entries(opts.words ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const words: BanglishWord[] = [];
  const digits = (s: string): string => (opts.digits === "bangla" ? toBanglaDigits(s) : s);

  /** What a word must become, when that does not depend on how it is read. */
  const fixed = (input: string, key: string, loud: boolean): BanglishReading | undefined => {
    const mine = own.get(key);
    if (mine !== undefined) return { output: mine, sure: true, others: [] };
    if (opts.english === "keep" && ENGLISH_WORDS.has(key) && !SHORT_FORMS.has(key))
      return { output: input, sure: true, others: [] };
    if (!loud && /^[A-Z]{2,5}$/.test(input) && !SHORT_FORMS.has(key) && !ENGLISH_WORDS.has(key))
      // A short name in capitals, such as GP or USSD.
      return { output: input, sure: false, others: read(key).others };
    return undefined;
  };

  // A sentence at a time, so that an English one can stay English and a model sees all of it.
  const out = text.replace(
    /[^.!?।\n]+(?:\.(?=\S)[^.!?।\n]*)*[.!?।\n]*/g,
    (sentence, start: number) => {
      if (isEnglish(sentence)) return sentence;
      const loud = !/[a-z]/.test(sentence);
      const found: { input: string; key: string; index: number; reading?: BanglishReading }[] = [];
      const parts: (string | number)[] = [];
      const add = (input: string, index: number): void => {
        const key = input.toLowerCase().replace(/['’]/g, "");
        parts.push(found.push({ input, key, index, reading: fixed(input, key, loud) }) - 1);
      };
      let at = 0;
      for (const m of sentence.matchAll(PIECES)) {
        const [piece, number, unit] = m;
        parts.push(sentence.slice(at, m.index));
        at = m.index + piece.length;
        if (number !== undefined && unit !== undefined) {
          parts.push(digits(number));
          add(unit, start + m.index + number.length);
        } else if (/^[A-Za-z'’]+$/.test(piece)) add(piece, start + m.index);
        else parts.push(/^\d+$/.test(piece) ? digits(piece) : piece);
      }
      parts.push(sentence.slice(at));

      const chosen = opts.model?.choose(
        found.map(({ key, reading }) =>
          reading === undefined
            ? forModel(key)
            : { roman: key, fixed: reading.output, options: [] },
        ),
      );
      const outputs = found.map(({ input, key, index, reading }, i) => {
        const { output, sure, others } = reading ?? chosen?.[i] ?? read(key);
        const word = {
          input,
          output: output === key ? input : output,
          index,
          sure,
          others: [...others],
        };
        words.push(word);
        return word.output;
      });
      const done = parts.map((p) => (typeof p === "number" ? (outputs[p] as string) : p)).join("");
      return opts.dari === false || found.length === 0
        ? done
        : done.replace(/([\u0980-\u09FF])\.(\s*)$/, "$1।$2");
    },
  );
  return { text: out, words };
}
