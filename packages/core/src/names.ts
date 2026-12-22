import {
  BN_SOUNDS,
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

function parseName(input: string): { words: Word[]; late: boolean } {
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
  return { words: words.slice(0, MAX_WORDS), late: isLate };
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

function swap(a: string, i: number, b: string, j: number): number {
  const x = a[i] as string;
  const y = b[j] as string;
  if (x === y) return 0;
  const cost = SOUND_COSTS[x < y ? x + y : y + x];
  const c = cost ?? (isVowel(x) !== isVowel(y) ? 160 : 100);
  // Rafiqul and Shafiqul differ in one sound, but the first sound carries the name.
  return i === 0 && j === 0 && c >= 40 && !isVowel(x) ? c * 2 : c;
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

/** 0 to 100 for two sound codes. */
function soundScore(a: string, b: string): number {
  if (a === b) return 100;
  let row: number[] = [0];
  for (let j = 0; j < b.length; j++) row.push((row[j] as number) + gap(b, j));
  for (let i = 0; i < a.length; i++) {
    const next = [(row[0] as number) + gap(a, i)];
    for (let j = 0; j < b.length; j++)
      next.push(
        Math.min(
          (row[j] as number) + swap(a, i, b, j),
          (row[j + 1] as number) + gap(a, i),
          (next[j] as number) + gap(b, j),
        ),
      );
    row = next;
  }
  const size = Math.max(soundSize(a), soundSize(b));
  if (size === 0) return 0;
  return Math.max(0, 100 - Math.floor(((row[b.length] as number) * 160) / size));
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
  let score = soundScore(a.sound, b.sound);
  // Two words from different known lists are different names, however close they sound.
  if (a.cls !== "" && b.cls !== "") score = Math.min(score, 50);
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

/** The best way to pair the words of two names, keeping their order. */
function align(a: Word[], b: Word[], turned: boolean): { gain: number; pairs: Pair[] } {
  const best: { gain: number; pair: Pair | undefined; pi: number; pj: number }[][] = [];
  for (let i = 0; i <= a.length; i++) {
    best.push([]);
    for (let j = 0; j <= b.length; j++) {
      let cell = { gain: 0, pair: undefined as Pair | undefined, pi: -1, pj: -1 };
      const take = (pi: number, pj: number, add: number, pair?: Pair): void => {
        const gain = (best[pi]?.[pj]?.gain as number) + add;
        if (cell.pi === -1 || gain > cell.gain) cell = { gain, pair, pi, pj };
      };
      if (i > 0 && j > 0) {
        const s = wordScore(a[i - 1] as Word, b[j - 1] as Word, turned);
        if (s.score >= KEEP) {
          const w = weightOf(a, i - 1, 1) + weightOf(b, j - 1, 1);
          take(i - 1, j - 1, w * s.score, { i: i - 1, ni: 1, j: j - 1, nj: 1, ...s });
        }
      }
      // Two or three words on one side against one on the other: নুর উদ্দিন and Nuruddin.
      for (let n = 2; n <= 3; n++) {
        if (i >= n && j >= 1 && whole(a, i - n, n) && whole(b, j - 1, 1)) {
          const score = joinScore(a, i - n, n, b[j - 1] as Word);
          if (score >= 85) {
            const w = weightOf(a, i - n, n) + weightOf(b, j - 1, 1);
            take(i - n, j - 1, w * score, {
              i: i - n,
              ni: n,
              j: j - 1,
              nj: 1,
              score,
              code: "joined",
            });
          }
        }
        if (j >= n && i >= 1 && whole(b, j - n, n) && whole(a, i - 1, 1)) {
          const score = joinScore(b, j - n, n, a[i - 1] as Word);
          if (score >= 85) {
            const w = weightOf(a, i - 1, 1) + weightOf(b, j - n, n);
            take(i - 1, j - n, w * score, {
              i: i - 1,
              ni: 1,
              j: j - n,
              nj: n,
              score,
              code: "joined",
            });
          }
        }
      }
      if (i > 0) take(i - 1, j, 0);
      if (j > 0) take(i, j - 1, 0);
      (best[i] as (typeof best)[number]).push(cell);
    }
  }
  const pairs: Pair[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    const cell = best[i]?.[j] as (typeof best)[number][number];
    if (cell.pair) pairs.unshift(cell.pair);
    i = cell.pi;
    j = cell.pj;
  }
  return { gain: (best[a.length]?.[b.length] as { gain: number }).gain, pairs };
}

function joinScore(words: Word[], from: number, n: number, one: Word): number {
  const sound = joinSound(words, from, n);
  // Far apart in length means far apart in sound. This check saves most of the work.
  return Math.abs(sound.length - one.sound.length) > 4 ? 0 : soundScore(sound, one.sound);
}

const whole = (words: Word[], from: number, n: number): boolean =>
  words.slice(from, from + n).every((w) => w.initial === "");

/** True when one side still has a word without a partner. */
const idle = (found: { pairs: Pair[] }, words: Word[], side: "a" | "b"): boolean =>
  found.pairs.reduce((n, p) => n + (side === "a" ? p.ni : p.nj), 0) < words.length;

const joinSound = (words: Word[], from: number, n: number): string => {
  let s = "";
  for (let k = from; k < from + n; k++) s += (words[k] as Word).sound;
  return squeeze(s);
};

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
  if (typeof a !== "string" || typeof b !== "string")
    throw new TypeError("matchNames expects two strings");
  if (a.length > MAX_LENGTH || b.length > MAX_LENGTH)
    throw new RangeError(`A name can have at most ${MAX_LENGTH} characters`);
  const match = opts.match ?? 88;
  const review = opts.review ?? 70;
  if (!(review >= 0 && review <= match && match <= 100))
    throw new RangeError("Thresholds need 0 <= review <= match <= 100");

  const x = parseName(a);
  const y = parseName(b);
  const reasons: NameReason[] = [];
  if (x.late !== y.late)
    reasons.push({ code: "late", a: x.late ? a.trim() : "", b: y.late ? b.trim() : "", score: 0 });
  if (x.words.length === 0 || y.words.length === 0)
    return { score: 0, verdict: "different", reasons };

  const total = weightOf(x.words, 0, x.words.length) + weightOf(y.words, 0, y.words.length);
  let left = x.words;
  let right = y.words;
  let found = align(left, right, false);
  let turned = false;
  // Rahman, Abdur: try moving the last word to the front, on either side.
  if (idle(found, x.words, "a") && idle(found, y.words, "b")) {
    const turn = (w: Word[]): Word[] => [w[w.length - 1] as Word, ...w.slice(0, -1)];
    for (const [l, r] of [
      [turn(x.words), y.words],
      [x.words, turn(y.words)],
    ] as [Word[], Word[]][]) {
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
        a: textOf(left, p.i, p.ni),
        b: textOf(right, p.j, p.nj),
        score: p.score,
      });
  }
  const lone = (words: Word[], used: Set<number>): Word[] => words.filter((_, k) => !used.has(k));
  const onlyA = lone(left, usedA);
  const onlyB = lone(right, usedB);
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
      const w = Math.max(weightOf(left, p.i, p.ni), weightOf(right, p.j, p.nj));
      if (w >= 50 && (p.code === "initial" || p.score < SAME)) return "review";
      if (p.code !== "initial" && w > 20) evidence += w;
    }
    return evidence >= 70 ? "match" : "review";
  }
}

const COARSE: Readonly<Record<string, string>> = {
  Q: "S",
  C: "S",
  Z: "J",
  V: "B",
  F: "P",
  X: "N",
  G: "K",
  D: "T",
};

/**
 * Keys for finding candidate pairs in a large list without comparing every name with every other.
 * Two spellings of one name nearly always share a key. Index each record under its keys, then run
 * matchNames only on records that share one. Works across Bangla and English.
 *
 * @example nameKeys("মোঃ রহিম উদ্দিন") // ["RM"]
 */
export function nameKeys(name: string): string[] {
  if (typeof name !== "string") throw new TypeError("nameKeys expects a string");
  if (name.length > MAX_LENGTH)
    throw new RangeError(`A name can have at most ${MAX_LENGTH} characters`);
  const { words } = parseName(name);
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
      add(joinSound(real, k, 2));
  if (rare.length === 0)
    for (const w of real) if (w.weight > 20 || real.length === 1) keys.add(w.cls);
  return [...keys].sort();
}
