// Numbers as a speech recogniser writes them: দের হাজার, পাচশো, ফাস শ, উন আশি.
// Every way to read the words is tried, and a second likely value means "ask".

import { WORDS_0_99 } from "../data.js";
import { NUMBER_SPELLINGS, UNSURE_NUMBERS } from "../packs/dialect-data.js";
import { WORD_VARIANTS } from "../variants.js";
import { soundGap, soundsOf } from "./hearing.js";

/** A piece of the line. `glued` means no space stood before it: পাচশো is পাচ and শো. */
export interface Atom {
  text: string;
  sounds: string;
  from: number;
  to: number;
  glued: boolean;
  /** A comma or a full stop stands before it. */
  stop: boolean;
  /** Read as শো, and it was not spelled like one. */
  bent?: boolean;
  /** Written as another word, and only guessed to be this one. */
  guess?: boolean;
}

export type Role = "small" | "hundred" | "scale" | "part" | "mixed" | "digits" | "score" | "about";

interface Form {
  text: string;
  sounds: string;
  role: Role;
  value: number;
  /** Also an everyday word, or another number somewhere: only a number beside শো, হাজার or টাকা. */
  risky: boolean;
}

const nfc = (s: string): string => s.normalize("NFC");
export const words = (s: string): string[] => s.trim().split(/\s+/).map(nfc);

/** 1 = these spellings are the word itself. */
const exact = new Map<string, Form[]>();
const forms: Form[] = [];
const learn = (text: string, role: Role, value: number, risky = false): void => {
  const t = nfc(text);
  const had = exact.get(t) ?? [];
  if (had.some((f) => f.role === role && (f.value === value || (risky && value !== 28)))) return;
  const form = { text: t, sounds: soundsOf(t), role, value, risky };
  exact.set(t, [...had, form]);
  forms.push(form);
};

WORDS_0_99.forEach((w, n) => learn(w, "small", n));
for (const [w, n] of Object.entries(WORD_VARIANTS))
  if (nfc(w) !== nfc("কুড়ি")) learn(w, "small", n);
const DIALECT: readonly (readonly [string, number])[] = [
  ["এ্যাক অ্যাক", 1],
  ["দু দুইয়্যান", 2],
  ["চাইর ছাইর", 4],
  ["পাচ ফাঁচ ফাচ ফাছ হাঁচ হাচ পাঁস পাইচ", 5],
  ["ছও ছয় ছৈ", 6],
  ["আষ্ট আস্ট আস্টো আষ্টো", 8],
  ["নও নই নৈ", 9],
  ["দস", 10],
  ["এগাড়ো এগরো এগার", 11],
  ["চইদ্দ চৈদ্দ চোইদ্দ চইদ্দো সইদ্দ চইদ্য", 14],
  ["পোনারো পোনার পনারো পোনরো পনর পোনেরো পোনের ফনেরো ফন্দ্রো হনেরো হনরো পন্দ্রো", 15],
  ["ষুলো ষোলু", 16],
  ["সতরো হতরো", 17],
  ["আডারো আডারঅ আঠেরো আটারো আঠরো", 18],
  ["উন্নিশ উনিস", 19],
  ["একইশ", 21],
  ["চব্বিস চইব্বিশ", 24],
  ["ফঁচিশ ফচিশ হঁচিশ হচিশ পচিশ", 25],
  ["তিশ তিরিস", 30],
  ["ফঁয়ত্রিশ ফয়ত্রিশ হঁয়ত্রিশ ফাইতিরিশ ফইত্রিশ", 35],
  ["চাল্লিশ চইল্লিশ চল্লিস", 40],
  ["ফঁয়তাল্লিশ ফইতাল্লিশ হঁয়তাল্লিশ", 45],
  ["ফঞ্চাশ ফইঞ্চাশ পনচাশ হঞ্চাশ ফইনচাশ হনচাশ", 50],
  ["তেপান্ন তেপ্পান্ন", 53],
  ["উনহত্তর উনহত্তইর উনহত্তুর", 69],
  ["নিন্নানব্বই নিন্যানব্বই", 99],
  ["ষাইট শাইট", 60],
  ["আষ্টাইশ আটাইশ আঠাইশ", 28],
  ["আঠ", 8],
  ["সত্তইর সত্তুর হত্তর হত্তইর", 70],
  ["ফঁচাত্তর হঁচাত্তর", 75],
  ["ফঁচাশি হঁচাশি", 85],
  ["নব্বুই নব্বাই নব্বোই", 90],
  ["ফঁচানব্বই হঁচানব্বই", 95],
  ["নিরানব্বুই", 99],
];
for (const [w, n] of DIALECT) for (const x of words(w)) learn(x, "small", n);
for (const [n, w] of NUMBER_SPELLINGS) for (const x of words(w)) learn(x, "small", n);
const RISKY: readonly (readonly [string, number])[] = [
  ["ছ", 6],
  ["ফাস ফাশ ফাঁস হাঁস পাস পাশ", 5],
  ["হাত ছাত", 7],
  ["ন লয় ল", 9],
  ["হাইট", 60],
  ["আসি", 80],
  ["বিষ", 20],
  ["সাট শাট", 60],
];
for (const [w, n] of RISKY) for (const x of words(w)) learn(x, "small", n, true);
for (const [n, w] of UNSURE_NUMBERS) for (const x of words(w)) learn(x, "small", n, true);
// হাস শ is 500 in one area and 700 in the next, and আঠাশি is 88 or a misheard 28.
for (const [w, n] of [
  ["হাস", 5],
  ["হাস", 7],
  ["হাশ", 5],
  ["হাশ", 7],
  ["হাছ", 5],
  ["হাছ", 7],
  // সতর is সতেরো, or সত্তর with a lost ত.
  ["সতর", 17],
  ["সতর", 70],
  // বশ হাজার is বিশ or দশ.
  ["বশ", 20],
  ["বশ", 10],
  ["আঠাশি", 88],
  ["আঠাশি", 28],
  ["আঠাসি", 88],
  ["আঠাসি", 28],
] as const) {
  const form: Form = { text: w, sounds: soundsOf(w), role: "small", value: n, risky: true };
  exact.set(w, [...(exact.get(w) ?? []).filter((f) => f.value !== n), form]);
}
// আটাশ for some and আড়াইশো for others.
learn("আডাইশ", "small", 250);
for (const w of words("কুড়ি কুরি খুরি খুড়ি")) learn(w, "score", 20);
for (const w of words("শো শোই শই শু শুর শ শত শতো শও শোর শোয়ের সো")) learn(w, "hundred", 100);
for (const w of words("হাজার আজার হাযার আযার হাজর আজ্জার হাজারের আজারের আজারর হাজারটা"))
  learn(w, "scale", 1000);
for (const w of words("লাখ লক্ষ লাক লাক্ক লাখের লাহ")) learn(w, "scale", 100_000);
for (const w of words("কোটি কুটি")) learn(w, "scale", 10_000_000);
for (const w of words("দেড় দ্যাড় দেইড় দের")) learn(w, "mixed", 1.5);
for (const w of words("আড়াই")) learn(w, "mixed", 2.5);
for (const w of words("আধা")) learn(w, "mixed", 0.5, true);
for (const w of words("সারে সাড়ে সাইড়ে হাড়ে হারে ছাড়ে শাড়ে")) learn(w, "part", 0.5);
for (const w of words("সোয়া সওয়া সুয়া ছোয়া ছওয়া সোয়")) learn(w, "part", 0.25);
for (const w of words("পুনে পৌনে পোনে পনে ফৌনে ফনে ফোনে পৌণে")) learn(w, "part", -0.25);
for (const w of words("খানেক খানিক")) learn(w, "about", 1);
for (const [w, n] of [
  ["দেড়েক", 1.5],
  ["দেরেক", 1.5],
  ["আড়াইয়েক", 2.5],
  ["দুয়েক", 2],
  ["তিনেক", 3],
  ["চারেক", 4],
  ["পাঁচেক", 5],
  ["ছয়েক", 6],
  ["সাতেক", 7],
  ["আটেক", 8],
  ["দশেক", 10],
  ["বিশেক", 20],
] as const)
  learn(w, "about", n);

/** Above this, a repaired name is offered but not trusted. */
export const SURE = 0.35;
/** The same for a number word. Every usual spelling is on the list, so a word that is not is a risk. */
export const SURE_NUMBER = 0.19;
/** Another value this close in sound is a real second choice. */
export const RIVAL = 0.45;
const MOST = 1;

interface Arc {
  end: number;
  role: Role;
  value: number;
  cost: number;
  risky: boolean;
}

export interface HeardNumber {
  value: number;
  end: number;
  cost: number;
  /** The cost of its worst word. */
  worst: number;
  /** Other values the same words can stand for, nearest first. */
  others: number[];
  /** Only a scale: হাজার টাকা, with no number before it. */
  bare: boolean;
  risky: boolean;
  about: boolean;
  /** Made of a word that is not spelled as a number word. */
  fixed: boolean;
  /** "ছয় হাজার তিন": a lost শো is more likely than 6,003. */
  gap: boolean;
  /** Bent, and yet no other number sounds close: আঠাত্তর. */
  alone: boolean;
  /** It began with শো, so the number before it may be lost: চায়ের শো বিশ. */
  head: boolean;
}

/** The closest number words for a sound, with their cost. */
const cache = new Map<string, readonly (readonly [Form, number])[]>();
function closest(text: string): readonly (readonly [Form, number])[] {
  const had = cache.get(text);
  if (had) return had;
  const sounds = soundsOf(text);
  const out: (readonly [Form, number])[] = (exact.get(text) ?? []).map((f) => [f, 0] as const);
  // A word of one or two sounds is near everything, so only its own spelling counts.
  const most = Math.min(MOST, 0.24 * sounds.length);
  // পাচ is five and nothing else, so a word that is known is not also a misheard other one.
  if (sounds.length > 1 && !out.some(([f]) => !f.risky))
    for (const f of forms) {
      if (
        f.text === text ||
        f.sounds.length < 2 ||
        f.role === "hundred" ||
        f.role === "about" ||
        Math.abs(f.sounds.length - sounds.length) > 3
      )
        continue;
      if (f.role === "scale" && sounds.length < 4) continue; // যার is not হাজার
      const gap = soundGap(sounds, f.sounds, most);
      if (gap <= most) out.push([f, Math.max(0.1, gap)]);
    }
  if (cache.size > 5000) cache.clear();
  cache.set(text, out);
  return out;
}

/** How close a word sounds to any number word. */
export const numberGap = (text: string): number =>
  Math.min(Infinity, ...closest(text).map(([, c]) => c));

/** Is this word, as spelled, a number word and nothing else? */
export const isNumberWord = (text: string): boolean =>
  /^\d/.test(text) || (exact.get(text)?.some((f) => !f.risky) ?? false);

/** The value of a word that is a number from 1 to 99 and nothing else. */
export const numberValue = (text: string): number =>
  exact.get(text)?.find((f) => f.role === "small" && !f.risky)?.value ?? 0;

const TAILS = words("শোই শই শুর শু শোয়ের শোর শত শতো শও শো সো শ হাজারের হাজার আজার লাখ");

/** পাচশো is পাচ and শো; দেরশ is দের and শ. Null when the word is no such pair. */
export function splitNumber(word: string): [string, string] | null {
  if (exact.has(word)) return null;
  for (const t of TAILS) {
    const head = word.slice(0, -t.length);
    if (word.endsWith(t) && /^(?:ন|ছ)$/.test(head) && /^শ/.test(t)) return [head, t];
    if (!word.endsWith(t) || head.length < 2 || /[\u09CD]$/.test(head)) continue;
    if (/^\d+$/.test(head)) return [head, t];
    const gap = numberGap(head);
    if (gap <= SURE && gap <= numberGap(word)) return [head, t];
  }
  return null;
}

function arcsAt(atoms: readonly Atom[], i: number, plain: (a: Atom) => boolean): Arc[] {
  const out: Arc[] = [];
  let text = "";
  let spaces = 0;
  for (let j = i; j < atoms.length && j < i + 3; j++) {
    const a = atoms[j] as Atom;
    if (j > i && (a.stop || plain(atoms[i] as Atom))) break;
    if (j > i && !a.glued) spaces++;
    text += a.text;
    if (/^\d/.test(text)) {
      // Only digits: 8বিরাশি is not a number.
      const value = Number(text.replace(/,/g, ""));
      if (j === i && Number.isFinite(value)) {
        out.push({ end: j + 1, role: "digits", value, cost: 0, risky: false });
      }
      break;
    }
    // উন আশি is one word written as two. দুই শো is two words.
    if (j > i && isNumberWord(a.text)) {
      if (
        isNumberWord((atoms[i] as Atom).text) ||
        exact.get(a.text)?.some((f) => f.role !== "small")
      )
        break;
    }
    // আট আর হাজার may be আঠারো হাজার, or eight and a thousand.
    if (j > i && plain(a)) spaces += 3;
    const known = j === i && plain(a);
    for (const [f, cost] of closest(text)) {
      if (known && cost > 0) continue;
      if (j > i && (f.role !== "small" || soundGap(f.sounds, (atoms[i] as Atom).sounds) < 0.3))
        continue;
      out.push({
        end: j + 1,
        role: f.role,
        value: f.value,
        cost: cost + spaces * 0.1,
        risky: f.risky,
      });
    }
  }
  return out;
}

interface State {
  total: number;
  now: number | null;
  part: number;
  half: boolean;
  room: number;
  last: number;
  cost: number;
  worst: number;
  arcs: number;
  risky: boolean;
  about: boolean;
  bare: boolean;
  fixed: boolean;
  small: number;
  /** A শো was said since the last হাজার. */
  hundreds: boolean;
  /** It began with হাজার, so a number before it may be lost: কিন হাজার একশো. */
  open: boolean;
  head: boolean;
}

/** Read the number that starts at atom i, in every way that makes sense. */
export function heardNumber(
  atoms: readonly Atom[],
  i: number,
  plain: (a: Atom) => boolean,
): HeardNumber | null {
  const done: (State & { end: number; value: number })[] = [];
  let steps = 0;
  const walk = (at: number, s: State): void => {
    if (++steps > 4000) return;
    if (s.arcs && !s.half) {
      const value = s.total + (s.now ?? 0);
      done.push({ ...s, end: at, value });
    }
    if (at >= atoms.length || s.arcs > 9 || s.about || (at > i && (atoms[at] as Atom).stop)) return;
    for (const a of arcsAt(atoms, at, plain)) {
      const n: State = {
        ...s,
        cost: s.cost + a.cost,
        worst: Math.max(s.worst, a.cost),
        arcs: s.arcs + 1,
        risky: s.risky || a.risky,
        fixed: s.fixed || a.cost > 0,
        bare: false,
      };
      const round =
        a.role === "digits"
          ? [10_000_000, 100_000, 1000, 100].find((u) => a.value >= u && a.value % u === 0)
          : 0;
      if (round && s.half) {
        // পৌনে 200, সাড়ে 3000: a speech model may write the words after সাড়ে as digits.
        n.now = a.value + s.part * round;
        n.part = 0;
        n.half = false;
        n.room = 1;
        n.small = 0;
      } else if (
        round === a.value &&
        s.now !== null &&
        s.arcs === 1 &&
        s.now % 1 === 0.5 &&
        s.now < 3
      ) {
        n.now = s.now * a.value; // দেড় 100, আড়াই 1000
        n.room = 1;
        n.small = 0;
      } else if (a.role === "small" || a.role === "digits") {
        if (s.now !== null && !(a.role === "small" && a.value > 0 && a.value < s.room)) continue;
        if (s.last && a.role === "digits" && a.value >= s.last) continue;
        n.now = (s.now ?? 0) + a.value + s.part;
        n.part = 0;
        n.half = false;
        n.room = 1;
        n.small = a.value;
      } else if (a.role === "score") {
        // তিন কুড়ি is 60, and তিন কুড়ি পাঁচ is 65. একশো কুড়ি is 120.
        n.room = 1;
        if (
          s.now !== null &&
          s.room === 1 &&
          ((s.small > 0 && s.small < 11 && s.now === s.small) || s.now === 1.5 || s.now === 2.5)
        ) {
          n.now = s.now * 20;
          n.room = 20;
        } else if (s.now === null || s.room > 20) n.now = (s.now ?? 0) + 20 + s.part;
        else continue;
        n.part = 0;
        n.half = false;
        n.small = 20;
      } else if (a.role === "mixed") {
        if (s.now !== null || s.half) continue;
        n.now = a.value;
        n.room = 1;
        n.small = 0;
      } else if (a.role === "part") {
        if (s.now !== null || s.half) continue;
        n.part = a.value;
        n.half = true;
      } else if (a.role === "hundred") {
        if (s.now !== null && s.now >= 100) continue;
        if (
          s.hundreds ||
          s.room === 100 ||
          (s.now === null && s.last) ||
          (s.half && a.value === 0.5)
        )
          continue;
        if (s.half && s.part === 0.5) continue;
        n.now = (s.now ?? 1 + s.part) * 100;
        if (s.last && n.now >= s.last) continue;
        n.part = 0;
        n.half = false;
        n.hundreds = true;
        n.room = 100;
        n.bare = s.now === null && !s.half;
        n.head = s.head || n.bare;
        n.small = 0;
      } else if (a.role === "scale") {
        // লেইখা is not লাখ: a scale with no number before it has to be spelled as one.
        if (s.now === null && !s.half && a.cost > 0.1) continue;
        if (s.half && s.part === 0.5) continue;
        if (s.last && a.value >= s.last) continue;
        if (s.now === null && s.last) continue;
        n.total = s.total + (s.now ?? 1 + s.part) * a.value;
        n.now = null;
        n.part = 0;
        n.half = false;
        n.room = 1;
        n.last = a.value;
        n.hundreds = false;
        n.open = s.open || (s.now === null && !s.half);
        n.bare = s.now === null && !s.half;
        n.small = 0;
      } else {
        // হাজার খানেক, শ পাঁচেক, দশেক
        if (s.now !== null && s.now !== 100) continue;
        const unit = s.now === 100 ? 100 : s.last || 1;
        if (unit === 1 && a.value < 2) continue;
        n.total = a.value * unit;
        n.now = null;
        n.about = true;
      }
      walk(a.end, n);
    }
  };
  walk(i, {
    total: 0, now: null, part: 0, half: false, room: 1, last: 0, cost: 0, worst: 0, arcs: 0,
    risky: false, about: false, bare: false, fixed: false, small: 0, hundreds: false, open: false, head: false,
  }); // prettier-ignore
  if (!done.length) return null;
  // The reading that uses the most words, unless it had to bend them much more.
  const score = (d: (typeof done)[number]): number => d.cost - (d.end - i) * 0.55;
  done.sort((a, b) => score(a) - score(b) || a.cost - b.cost);
  const best = done[0] as (typeof done)[number];
  const others = new Map<number, number>();
  for (const d of done)
    if (d.value !== best.value && d.end === best.end && d.cost <= best.cost + RIVAL)
      others.set(d.value, Math.min(others.get(d.value) ?? Infinity, d.cost));
  // ছয় হাজার তিন may be 6,300, and এক লাখ বিশ is often said for 1,20,000.
  const tail = best.last > 0 && best.now !== null && best.small === best.now ? best.now : 0;
  const lostHundred = tail > 0 && (best.last === 1000 ? tail < 10 : tail < 100);
  if (lostHundred) others.set(best.total + tail * (best.last === 1000 ? 100 : best.last / 100), 0);
  return {
    value: best.value,
    end: best.end,
    cost: Math.round(best.cost * 1000) / 1000,
    worst: Math.round(best.worst * 1000) / 1000,
    others: [...others].sort((a, b) => a[1] - b[1]).map(([v]) => v),
    bare: best.bare || best.open,
    risky: best.risky,
    about: best.about,
    fixed: best.fixed,
    gap: lostHundred,
    head: best.head,
    alone:
      best.worst <= 0.3 &&
      soundsOf(
        atoms
          .slice(i, best.end)
          .map((a) => a.text)
          .join(""),
      ).length > 5 &&
      !done.some((d) => d.value !== best.value && d.end === best.end && d.cost <= best.cost + 0.7),
  };
}
