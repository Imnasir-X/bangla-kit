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

interface Reading {
  output: string;
  sure: boolean;
  others: readonly string[];
}

const CLEAR_LEAD = 1;
const CLEAR_SCORE = 4.5;
const CACHE = 50_000;

let search: BanglishSearch | null = null;
const cache = new Map<string, Reading>();

/** Unpack the word list. How it is packed is in scripts/build-banglish-words.mjs. */
function loadSearch(): BanglishSearch {
  // The search reads ড়, ঢ় and য় as one letter each.
  const ranks = new Map([...spokenWords()].map(([w, rank]) => [oneLetter(w), rank]));
  let word = "";
  for (const [, same, rest, rank] of WORDS.matchAll(/(\d)([^\dA-Z]+)([A-Z])/g)) {
    word = word.slice(0, Number(same)) + (rest as string);
    const value = ((rank as string).charCodeAt(0) - 65) / 1.8;
    ranks.set(word, Math.min(value, ranks.get(word) ?? value));
  }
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

function read(word: string): Reading {
  // Pleaseee and naaaa.
  const plain = word.replace(/(.)\1{2,}/g, "$1");
  const old = cache.get(plain);
  if (old !== undefined) return old;
  const known = (SHORT_FORMS.get(plain) ?? englishWord(plain))?.normalize("NFC");
  let reading: Reading;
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

  const convert = (input: string, index: number, loud: boolean): string => {
    const key = input.toLowerCase().replace(/['’]/g, "");
    const mine = own.get(key);
    let reading: Reading;
    if (mine !== undefined) reading = { output: mine, sure: true, others: [] };
    else if (opts.english === "keep" && ENGLISH_WORDS.has(key) && !SHORT_FORMS.has(key))
      reading = { output: input, sure: true, others: [] };
    else if (
      !loud &&
      /^[A-Z]{2,5}$/.test(input) &&
      !SHORT_FORMS.has(key) &&
      !ENGLISH_WORDS.has(key)
    )
      // A short name in capitals, such as GP or USSD.
      reading = { output: input, sure: false, others: read(key).others };
    else reading = read(key);
    const { output, sure, others } = reading;
    words.push({
      input,
      output: output === key ? input : output,
      index,
      sure,
      others: [...others],
    });
    return (words[words.length - 1] as BanglishWord).output;
  };

  // A sentence at a time, so that an English one can stay English.
  let start = 0;
  const out = text.replace(
    /[^.!?।\n]+(?:\.(?=\S)[^.!?।\n]*)*[.!?।\n]*/g,
    (sentence, index: number) => {
      start = index;
      if (isEnglish(sentence)) return sentence;
      const before = words.length;
      const loud = !/[a-z]/.test(sentence);
      const done = sentence.replace(
        PIECES,
        (piece: string, number: string | undefined, unit: string | undefined, at: number) => {
          if (number !== undefined && unit !== undefined)
            return digits(number) + convert(unit, start + at + number.length, loud);
          if (/^[A-Za-z'’]+$/.test(piece)) return convert(piece, start + at, loud);
          return /^\d+$/.test(piece) ? digits(piece) : piece;
        },
      );
      return opts.dari === false || words.length === before
        ? done
        : done.replace(/([\u0980-\u09FF])\.(\s*)$/, "$1।$2");
    },
  );
  return { text: out, words };
}
