import {
  BN_SOUNDS,
  COARSE,
  LATIN_ACCENTS,
  LATIN_SOUNDS,
  LETTER_NAMES,
  NAME_CLASSES,
  NAME_INITIAL_SETS,
  NAME_LATE,
  NAME_TITLES,
  SOUND_COSTS,
} from "./names-data.js";

// Every step uses whole numbers and plain character loops, so the Python, PHP and Java packages
// return exactly the same scores. If you change a rule here, change it there: spec/ checks it.

export type NameVerdict = "match" | "review" | "different";

export type NameReasonCode =
  /** The words are written differently but sound the same or belong to the same known spelling. */
  | "spelling"
  /** The words are close, but not the same. A person should look. */
  | "similar"
  /** An initial stands for a full word: M. and Mohammad. */
  | "initial"
  /** One side writes as two words what the other writes as one. */
  | "joined"
  /** The same words in another order. */
  | "order"
  /** A word is only on one side. */
  | "missing"
  /** Md. on one side and Mst. on the other. */
  | "prefix-conflict"
  /** One side says the person has died (Late, মৃত, মরহুম). */
  | "late";

export interface NameReason {
  code: NameReasonCode;
  /** The word or words from the first name. Empty when it has none. */
  a: string;
  /** The word or words from the second name. Empty when it has none. */
  b: string;
  /** How close these words are, 0 to 100. 0 for a word with no partner. */
  score: number;
}

export interface NameMatch {
  /** 0 to 100. It ranks pairs. It is not a probability. */
  score: number;
  verdict: NameVerdict;
  reasons: NameReason[];
}

export interface MatchNamesOptions {
  /** The lowest score called a match. Default 88. */
  match?: number;
  /** The lowest score sent to a person for review. Default 70. Below it is "different". */
  review?: number;
}

interface Word {
  text: string;
  /** Sound code. */
  sound: string;
  /** Class id for words with a known list of spellings. */
  cls: string;
  weight: number;
  /** The letter, when the word is an initial. */
  initial: string;
}

const HASANTA = "\u09CD";
const NUKTA = "\u09BC";
const MAX_LENGTH = 300;
const MAX_WORDS = 12;

interface Tables {
  cls: Map<string, { id: string; weight: number }>;
  titles: Set<string>;
  late: Set<string>;
  sets: Set<string>;
}
let tables: Tables | undefined;
function load(): Tables {
  if (tables) return tables;
  const cls = new Map<string, { id: string; weight: number }>();
  for (const c of NAME_CLASSES)
    for (const f of c.forms.split(" ")) cls.set(clean(f), { id: c.id, weight: c.weight });
  tables = {
    cls,
    titles: new Set(NAME_TITLES.split(" ").map(clean)),
    late: new Set(NAME_LATE.split(" ").map(clean)),
    sets: new Set(NAME_INITIAL_SETS.split(" ")),
  };
  return tables;
}

const isBn = (c: string): boolean => c >= "\u0980" && c <= "\u09FF";
const isLatin = (c: string): boolean => c >= "a" && c <= "z";
const isVowel = (c: string | undefined): boolean => c !== undefined && "aeiou*+".includes(c);

/** One spelling per letter, lower case, without marks that do not change a name. */
function clean(input: string): string {
  let out = "";
  const s = input.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    const next = s[i + 1];
    if (c === "\u09DC") out += "ড" + NUKTA;
    else if (c === "\u09DD") out += "ঢ" + NUKTA;
    else if (c === "\u09DF") out += "য" + NUKTA;
    else if (c === "\u09C7" && next === "\u09BE") {
      out += "\u09CB";
      i++;
    } else if (c === "\u09C7" && next === "\u09D7") {
      out += "\u09CC";
      i++;
    } else if (c === "\u0985" && next === "\u09BE") {
      out += "আ";
      i++;
    } else if (c === "\u0981")
      continue; // ঁ is dropped as often as it is written
    // The colon and the digit ০ are typed in place of ঃ: মো: রহিম
    else if (c === ":" && i > 0 && isBn(s[i - 1] as string)) out += "\u0983";
    else if (isLatin(c) || (isBn(c) && !(c >= "\u09E4" && c <= "\u09EF"))) out += c;
    else if (LATIN_ACCENTS[c] !== undefined) out += LATIN_ACCENTS[c];
    else if (c === "'" || c === "\u2019" || c === "\u2018" || c === "`") continue;
    else if (c >= "\u0300" && c <= "\u036F")
      continue; // combining accents
    else if ((c >= "\u200B" && c <= "\u200F") || c === "\u2060" || c === "\uFEFF" || c === "\u00AD")
      continue;
    else out += " ";
  }
  return out;
}

/** এ কে এম, একেএম and এ.কে.এম. all become "akm". Returns "" when the word is not letter names. */
function letterNames(word: string): string {
  let out = "";
  let i = 0;
  while (i < word.length) {
    let hit = "";
    for (const name in LETTER_NAMES)
      if (name.length > hit.length && word.startsWith(name, i)) hit = name;
    if (hit === "") return "";
    out += LETTER_NAMES[hit];
    i += hit.length;
  }
  return out;
}

const isBnConsonant = (c: string | undefined): boolean =>
  c !== undefined &&
  ((c >= "\u0995" && c <= "\u09B9") || c === "\u09CE" || c === "\u09F0" || c === "\u09F1");

function bnSound(w: string): string {
  let out = "";
  for (let i = 0; i < w.length; i++) {
    const c = w[i] as string;
    const start = out === "";
    if (isBnConsonant(c)) {
      let letter = c;
      if (w[i + 1] === NUKTA) {
        letter += NUKTA;
        i++;
      }
      const joined = w[i - letter.length] === HASANTA;
      const next = w[i + 1];
      const before = joined ? w[i - letter.length - 1] : undefined;
      if (joined && letter === "য" && before !== "র") out += "Y";
      else if (joined && letter === "ব" && before !== "ব" && before !== "ম" && before !== "র")
        out += "W";
      else if (joined && letter === "ষ" && out.endsWith("K")) {
        // ক্ষ is a kh sound
      } else if (joined && letter === "গ" && out.endsWith("X")) {
        // ঙ্গ is a plain ng
      } else if (joined && letter === "ঞ" && out.endsWith("J")) out = out.slice(0, -1) + "GY";
      else if (letter === "য" + NUKTA) {
        // য় is a glide before a vowel (মায়া) and an i at the end of a syllable (রায়)
        const glide = next !== undefined && next >= "\u09BE" && next <= "\u09CC";
        const vowel = w[i - 2];
        if (glide && (vowel === "\u09CB" || vowel === "ও" || vowel === "উ")) {
          out = out.slice(0, -1) + "*W"; // আনোয়ার, জাওয়াদ, আউয়াল
          continue;
        }
        out += glide ? "Y" : i === w.length - 1 || isBnConsonant(next) ? "i" : "Y";
        if (!glide) continue;
      } else out += BN_SOUNDS[letter] ?? BN_SOUNDS[letter[0] as string] ?? "";
      // The unwritten vowel: between consonants, and after a conjunct at the end (শান্ত). A plain
      // last consonant may carry one when the letter before it does (তারাপদ, সুব্রত).
      if (isBnConsonant(next) || next === "\u0982" || next === "\u0983") out += "*";
      else if (next === undefined && joined) out += "*";
      else if (next === undefined && isBnConsonant(w[i - letter.length]))
        out += w[i - letter.length - 1] === HASANTA ? "*" : "+";
      else if (next !== undefined && next >= "\u0985" && next <= "\u0994") out += "*";
      continue;
    }
    if (c === "ই" && start && w[i + 1] === "উ") {
      out += "Yu";
      i++;
    } else if (c === "ই" && start && w[i + 1] === "য" && w[i + 2] === NUKTA) {
      out += "Y";
      i += 2;
    } else if (c === "ও" && start && w[i + 1] === "য" && w[i + 2] === NUKTA) {
      out += "W";
      i += 2;
    } else if ((c === "অ" || c === "এ") && w[i + 1] === HASANTA && w[i + 2] === "য") {
      out += "a"; // অ্যা, এ্যা
      i += w[i + 3] === "\u09BE" ? 3 : 2;
    } else out += BN_SOUNDS[c] ?? "";
  }
  return out;
}

function latinSound(w: string): string {
  let out = "";
  let i = 0;
  const vowelAt = (k: number): boolean => "aeiou".includes(w[k] ?? "-");
  if (/^[ei]u/.test(w) || /^yu/.test(w)) {
    out = "Yu"; // Eunus, Yunus
    i = 2;
  } else if (/^[ei]a/.test(w)) {
    out = "Ya"; // Easmin, Yasmin
    i = 2;
  }
  while (i < w.length) {
    const c = w[i] as string;
    if (c === "y" && !vowelAt(i + 1)) {
      out += "i";
      i++;
      continue;
    }
    if (c === "w" && !vowelAt(i + 1) && (w[i - 1] === "o" || w[i - 1] === "a")) {
      out = out.slice(0, -1) + "ou"; // Chowdhury, Rawshan
      i++;
      continue;
    }
    if (c === "a" && w[i + 1] === "u" && !vowelAt(i + 2)) {
      const rest = w.slice(i + 2);
      out += rest === "l" || rest === "r" || rest.startsWith("dd") ? "au" : "ou"; // Rezaul, Chaudhury
      i += 2;
      continue;
    }
    if (c === "c" && (w[i + 1] === "e" || w[i + 1] === "i" || w[i + 1] === "y")) {
      out += "S";
      i++;
      continue;
    }
    for (const [from, to] of LATIN_SOUNDS)
      if (w.startsWith(from, i)) {
        out += to;
        i += from.length;
        break;
      }
  }
  return out;
}

/** Doubled sounds count once: Hossain and Hosain, আব্বাস and Abas, গাফফার and Gaffar. */
function squeeze(s: string): string {
  let out = "";
  for (const c of s) {
    const last = out[out.length - 1];
    if (c === last) continue;
    if (c === "Q" && last === "C") continue; // চ্ছ
    if (last === "*" && "DFR".includes(c) && out[out.length - 2] === c) {
      out = out.slice(0, -1);
      continue;
    }
    if (c === "G" && last === "X") continue; // ng is one sound: সংগীতা, Sangeeta
    out += c;
  }
  return out;
}

function soundOf(text: string): string {
  let out = "";
  let run = "";
  const flush = (): void => {
    if (run !== "") out += isBn(run[0] as string) ? bnSound(run) : latinSound(run);
    run = "";
  };
  for (const c of text) {
    if (run !== "" && isBn(run[0] as string) !== isBn(c)) flush();
    run += c;
  }
  flush();
  return squeeze(out);
}

const initialWord = (text: string, letter: string): Word => ({
  text,
  sound: soundOf(letter),
  cls: "",
  weight: 20,
  initial: soundOf(letter)[0] ?? "",
});

/** The initials in a word: এ, একেএম, A, AKM, SM. Empty when it is an ordinary word. */
function initialsOf(text: string): string {
  if (isBn(text[0] as string)) {
    // Two letter names count only after এ, because আইভি (Ivy) and জেবি are names.
    const letters = letterNames(text);
    if (letters === "" && text.length === 1) return text;
    return letters.length !== 2 || text[0] === "এ" ? letters : "";
  }
  if (text.length === 1 || load().sets.has(text)) return text;
  if (text.length > 4) return "";
  for (const c of text) if ("aeiouy".includes(c)) return "";
  return text;
}

// Names repeat the same few thousand words, so working each one out once makes lists much faster.
const seen = new Map<string, Word[]>();
const SEEN_LIMIT = 20000;
function wordsOf(text: string): Word[] {
  let words = seen.get(text);
  if (!words) {
    words = readWord(text);
    if (seen.size >= SEEN_LIMIT) seen.clear();
    seen.set(text, words);
  }
  return words;
}

function readWord(text: string): Word[] {
  const known = load().cls.get(text);
  if (known)
    return [{ text, sound: soundOf(text), cls: known.id, weight: known.weight, initial: "" }];
  const letters = initialsOf(text);
  if (letters.length === 1) return [initialWord(text, letters)];
  if (letters !== "") return [...letters].map((l) => initialWord(l, l));
  return [{ text, sound: soundOf(text), cls: "", weight: 100, initial: "" }];
}

/** A name that was read once, to compare many times. */
export interface ParsedName {
  input: string;
  words: Word[];
  late: boolean;
  side: Side;
  /** The same name with its last word first. */
  turned?: Side;
}

export function parseName(input: string): ParsedName {
  if (typeof input !== "string") throw new TypeError("A name must be a string");
  if (input.length > MAX_LENGTH)
    throw new RangeError(`A name can have at most ${MAX_LENGTH} characters`);
  const { cls, titles, late } = load();
  let isLate = false;
  const words: Word[] = [];
  for (let part of clean(input).split(" ")) {
    if (part === "") continue;
    if (titles.has(part)) continue;
    if (late.has(part)) {
      isLate = true;
      continue;
    }
    // মোঃরহিম: the space after a short form is often missing.
    const cut = part.indexOf("\u0983");
    if (cut > 0 && cut < part.length - 1) {
      const head = part.slice(0, cut + 1);
      if (titles.has(head)) part = part.slice(cut + 1);
      else if (cls.has(head)) {
        words.push(...wordsOf(head));
        part = part.slice(cut + 1);
      }
    }
    for (const word of wordsOf(part)) if (word.sound !== "") words.push(word);
  }
  const kept = words.slice(0, MAX_WORDS);
  return { input, words: kept, late: isLate, side: sideOf(kept) };
}

const isFinalA = (s: string, i: number): boolean =>
  i === s.length - 1 && s[i] === "a" && i > 0 && !isVowel(s[i - 1]);

/** Cost of a sound that only one side has. */
function gap(s: string, i: number): number {
  const c = s[i] as string;
  if (c === "*" || c === "+") return 0;
  // Karim and Karima are two people: a final a is not a spelling choice.
  if (isFinalA(s, i)) return 150;
  if (isVowel(c)) return i === s.length - 1 ? 25 : 30;
  if (c === "H") return isVowel(s[i + 1]) ? 30 : 10; // Shah, John, Mahbub
  if (c === "Y") return 15;
  if (c === "W") return 25;
  return i === 0 ? 180 : 100;
}

/** The cost of every pair of sounds, by character code, so that long lists stay fast. */
let costs: Int16Array | undefined;
function costTable(): Int16Array {
  if (costs) return costs;
  costs = new Int16Array(128 * 128);
  for (let i = 0; i < 128; i++)
    for (let j = 0; j < 128; j++) {
      const x = String.fromCharCode(Math.min(i, j));
      const y = String.fromCharCode(Math.max(i, j));
      const other = isVowel(x) !== isVowel(y) ? 160 : 100;
      costs[i * 128 + j] = i === j ? 0 : (SOUND_COSTS[x + y] ?? other);
    }
  return costs;
}

function soundSize(s: string): number {
  let n = 0;
  for (const c of s)
    n +=
      c === "*" || c === "+"
        ? 10
        : isVowel(c)
          ? 40
          : c === "H" || c === "Y" || c === "W"
            ? 60
            : 100;
  return n;
}

/**
 * 0 to 100 for two sound codes. It stops with 0 as soon as the score cannot reach `least`, which
 * is what happens for most pairs in a list.
 */
function soundScore(a: string, b: string, least: number): number {
  if (a === b) return 100;
  const size = Math.max(soundSize(a), soundSize(b));
  if (size === 0) return 0;
  const limit = (101 - least) * size;
  const table = costTable();
  const n = b.length;
  const gaps: number[] = [];
  let row: number[] = [0];
  for (let j = 0; j < n; j++) {
    gaps.push(gap(b, j));
    row.push((row[j] as number) + (gaps[j] as number));
  }
  for (let i = 0; i < a.length; i++) {
    const g = gap(a, i);
    const code = a.charCodeAt(i) * 128;
    let last = (row[0] as number) + g;
    let low = last;
    const next = [last];
    for (let j = 0; j < n; j++) {
      let cost = table[code + b.charCodeAt(j)] as number;
      // Rafiqul and Shafiqul differ in one sound, but the first sound carries the name.
      if (i === 0 && j === 0 && cost >= 40 && !isVowel(a[0])) cost *= 2;
      last = Math.min(
        (row[j] as number) + cost,
        (row[j + 1] as number) + g,
        last + (gaps[j] as number),
      );
      if (last < low) low = last;
      next.push(last);
    }
    if (low * 160 >= limit) return 0;
    row = next;
  }
  const score = 100 - Math.floor(((row[n] as number) * 160) / size);
  return score < least ? 0 : score;
}

interface Pair {
  i: number;
  ni: number;
  j: number;
  nj: number;
  score: number;
  code: NameReasonCode | "same";
}

/** Words below this are not paired at all. */
const KEEP = 62;
/** Joined words below this are not paired. */
const JOIN = 85;
/** Words from this up count as spellings of one name. */
const SAME = 87;

function wordScore(
  a: Word,
  b: Word,
  turned: boolean,
): { score: number; code: NameReasonCode | "same" } {
  if (a.text === b.text) return { score: 100, code: "same" };
  if (a.cls !== "" && a.cls === b.cls) return { score: 100, code: "spelling" };
  if ((a.cls === "md" && b.cls === "mst") || (a.cls === "mst" && b.cls === "md"))
    return { score: 0, code: "similar" };
  if (a.initial !== "" || b.initial !== "") {
    const x = a.initial || (a.sound[0] as string);
    const y = b.initial || (b.sound[0] as string);
    if (a.initial !== "" && b.initial !== "") return { score: x === y ? 100 : 0, code: "spelling" };
    if (turned) return { score: 0, code: "initial" };
    const cost = x === y ? 0 : (SOUND_COSTS[x < y ? x + y : y + x] ?? 100);
    return { score: cost <= 20 ? 90 : 0, code: "initial" };
  }
  // Two words from different known lists are different names, however close they sound.
  if (a.cls !== "" && b.cls !== "") return { score: 0, code: "similar" };
  const score = soundScore(a.sound, b.sound, KEEP);
  return { score, code: score >= SAME ? "spelling" : "similar" };
}

const weightOf = (words: Word[], from: number, n: number): number => {
  let w = 0;
  for (let k = from; k < from + n; k++) w += (words[k] as Word).weight;
  return w;
};
const textOf = (words: Word[], from: number, n: number): string =>
  words
    .slice(from, from + n)
    .map((w) => w.text)
    .join(" ");

/** The words of one name, with what align() needs of them worked out once. */
interface Side {
  words: Word[];
  /** joins[n - 2][i] is the sound of the n words that end before i, written as one word. */
  joins: (string | undefined)[][];
}

/** `moved` says that the first word came from the end, so it has no neighbour to join. */
function sideOf(words: Word[], moved = false): Side {
  const joins = [2, 3].map((n) => {
    const out: (string | undefined)[] = [];
    for (let i = moved ? n + 1 : n; i <= words.length; i++) {
      const part = words.slice(i - n, i);
      if (part.every((w) => w.initial === "")) out[i] = squeeze(part.map((w) => w.sound).join(""));
    }
    return out;
  });
  return { words, joins };
}

function joinScore(joined: string | undefined, one: Word): number {
  if (joined === undefined || one.initial !== "") return 0;
  // Far apart in length means far apart in sound. This check saves most of the work.
  return Math.abs(joined.length - one.sound.length) > 4 ? 0 : soundScore(joined, one.sound, JOIN);
}

/** The best way to pair the words of two names, keeping their order. */
function align(left: Side, right: Side, turned: boolean): { gain: number; pairs: Pair[] } {
  const a = left.words;
  const b = right.words;
  const wide = b.length + 1;
  const gains: number[] = [];
  // The last step to each cell: a pair, or 1 when it skips a word of a and 0 a word of b.
  const steps: (Pair | 0 | 1)[] = [];
  for (let i = 0; i <= a.length; i++)
    for (let j = 0; j <= b.length; j++) {
      let gain = -1;
      let step: Pair | 0 | 1 = 0;
      const pair = (ni: number, nj: number, score: number, code: Pair["code"]): void => {
        const w = weightOf(a, i - ni, ni) + weightOf(b, j - nj, nj);
        const g = (gains[(i - ni) * wide + j - nj] as number) + w * score;
        if (g <= gain) return;
        gain = g;
        step = { i: i - ni, ni, j: j - nj, nj, score, code };
      };
      if (i > 0 && j > 0) {
        const x = a[i - 1] as Word;
        const y = b[j - 1] as Word;
        const s = wordScore(x, y, turned);
        if (s.score >= KEEP) pair(1, 1, s.score, s.code);
        // Two or three words on one side against one on the other: নুর উদ্দিন and Nuruddin.
        for (let n = 2; n <= 3; n++) {
          const p = joinScore(left.joins[n - 2]?.[i], y);
          if (p >= JOIN) pair(n, 1, p, "joined");
          const q = joinScore(right.joins[n - 2]?.[j], x);
          if (q >= JOIN) pair(1, n, q, "joined");
        }
      }
      const up = i > 0 ? (gains[(i - 1) * wide + j] as number) : -1;
      if (up > gain) {
        gain = up;
        step = 1;
      }
      const back = j > 0 ? (gains[i * wide + j - 1] as number) : -1;
      if (back > gain) {
        gain = back;
        step = 0;
      }
      gains.push(Math.max(0, gain));
      steps.push(step);
    }
  const pairs: Pair[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    const step = steps[i * wide + j] as Pair | 0 | 1;
    if (step === 0) j--;
    else if (step === 1) i--;
    else {
      pairs.unshift(step);
      ({ i, j } = step);
    }
  }
  return { gain: gains[gains.length - 1] as number, pairs };
}

/** True when a side still has a word without a partner. */
const idle = (pairs: Pair[], words: Word[], side: "ni" | "nj"): boolean =>
  pairs.reduce((n, p) => n + p[side], 0) < words.length;

/**
 * Compare two names of people, in Bangla or English letters or one of each, and say why.
 *
 * It knows Bangladeshi habits: মোঃ and Md. and Mohammad, titles, initials (এ কে এম and A.K.M.),
 * joined words, dropped words, and the many English spellings of one Bangla name.
 *
 * The score ranks pairs, it is not a probability, and two people can share a name. Use it to sort
 * records for a person to check, together with a date of birth or an ID number. Do not use it alone
 * to accept or refuse anyone.
 *
 * @example matchNames("মোঃ রহিম উদ্দিন", "Md. Raheem Uddin").verdict // "match"
 * @example matchNames("রহিম উদ্দিন", "Karim Uddin").verdict // "different"
 */
export function matchNames(a: string, b: string, opts: MatchNamesOptions = {}): NameMatch {
  return matchParsed(parseName(a), parseName(b), opts);
}

export function matchParsed(x: ParsedName, y: ParsedName, opts: MatchNamesOptions): NameMatch {
  const match = opts.match ?? 88;
  const review = opts.review ?? 70;
  if (!(review >= 0 && review <= match && match <= 100))
    throw new RangeError("Thresholds need 0 <= review <= match <= 100");

  const reasons: NameReason[] = [];
  if (x.late !== y.late)
    reasons.push({
      code: "late",
      a: x.late ? x.input.trim() : "",
      b: y.late ? y.input.trim() : "",
      score: 0,
    });
  if (x.words.length === 0 || y.words.length === 0)
    return { score: 0, verdict: "different", reasons };

  const total = weightOf(x.words, 0, x.words.length) + weightOf(y.words, 0, y.words.length);
  let left = x.side;
  let right = y.side;
  let found = align(left, right, false);
  let turned = false;
  // Rahman, Abdur: try moving the last word to the front, on either side.
  if (idle(found.pairs, x.words, "ni") && idle(found.pairs, y.words, "nj")) {
    const turn = (n: ParsedName): Side =>
      (n.turned ??= sideOf([...n.words.slice(-1), ...n.words.slice(0, -1)], true));
    for (const [l, r] of [
      [turn(x), y.side],
      [x.side, turn(y)],
    ] as const) {
      const t = align(l, r, true);
      t.gain -= total * 5;
      if (t.gain > found.gain) {
        found = t;
        left = l;
        right = r;
        turned = true;
      }
    }
  }
  let score = Math.floor(Math.max(0, found.gain) / total);

  const usedA = new Set<number>();
  const usedB = new Set<number>();
  for (const p of found.pairs) {
    for (let k = 0; k < p.ni; k++) usedA.add(p.i + k);
    for (let k = 0; k < p.nj; k++) usedB.add(p.j + k);
    if (p.code !== "same")
      reasons.push({
        code: p.code,
        a: textOf(left.words, p.i, p.ni),
        b: textOf(right.words, p.j, p.nj),
        score: p.score,
      });
  }
  const lone = (words: Word[], used: Set<number>): Word[] => words.filter((_, k) => !used.has(k));
  const onlyA = lone(left.words, usedA);
  const onlyB = lone(right.words, usedB);
  for (const w of onlyA) reasons.push({ code: "missing", a: w.text, b: "", score: 0 });
  for (const w of onlyB) reasons.push({ code: "missing", a: "", b: w.text, score: 0 });
  if (turned) reasons.push({ code: "order", a: "", b: "", score: 0 });

  const has = (words: Word[], id: string): Word | undefined => words.find((w) => w.cls === id);
  for (const [p, q] of [
    ["md", "mst"],
    ["mst", "md"],
  ] as const) {
    const l = has(onlyA, p);
    const r = has(onlyB, q);
    if (l && r) {
      reasons.push({ code: "prefix-conflict", a: l.text, b: r.text, score: 0 });
      score = Math.min(score, match - 1);
    }
  }
  score = Math.max(0, score);
  return { score, verdict: verdictOf(), reasons };

  function verdictOf(): NameVerdict {
    if (score < review) return "different";
    if (score < match) return "review";
    // A high score is not enough when a surname is on one side only, or when an initial stands for
    // the word that tells people apart: A. Naser may be Abu, Arif or Akbar.
    if ([...onlyA, ...onlyB].some((w) => w.weight >= 50)) return "review";
    let evidence = 0;
    for (const p of found.pairs) {
      const w = Math.max(weightOf(left.words, p.i, p.ni), weightOf(right.words, p.j, p.nj));
      if (w >= 50 && (p.code === "initial" || p.score < SAME)) return "review";
      if (p.code !== "initial" && w > 20) evidence += w;
    }
    return evidence >= 70 ? "match" : "review";
  }
}

/**
 * Keys for finding candidate pairs in a large list without comparing every name with every other.
 * Two spellings of one name nearly always share a key. Index each record under its keys, then run
 * matchNames only on records that share one. Works across Bangla and English.
 *
 * @example nameKeys("মোঃ রহিম উদ্দিন") // ["RM"]
 */
export function nameKeys(name: string): string[] {
  return keysOf(parseName(name));
}

export function keysOf({ words }: ParsedName): string[] {
  const skeleton = (sound: string): string => {
    let out = "";
    for (const c of sound) {
      if (isVowel(c) || c === "H" || c === "Y" || c === "W") continue;
      const k = COARSE[c] ?? c;
      if (out[out.length - 1] !== k) out += k;
    }
    return out;
  };
  const keys = new Set<string>();
  const add = (sound: string): void => {
    const k = skeleton(sound);
    keys.add(k === "" ? "~" + squeeze(sound).replace(/[*+]/g, "") : k);
  };
  const real = words.filter((w) => w.initial === "");
  // Very common words would put half the list under one key, so they count only when alone.
  const rare = real.filter((w) => w.weight >= 90);
  for (const w of rare) add(w.sound);
  for (let k = 0; k + 1 < real.length; k++)
    if ((real[k] as Word).weight > 20 && (real[k + 1] as Word).weight > 20)
      add(squeeze((real[k] as Word).sound + (real[k + 1] as Word).sound));
  if (rare.length === 0)
    for (const w of real) if (w.weight > 20 || real.length === 1) keys.add(w.cls);
  return [...keys].sort();
}
