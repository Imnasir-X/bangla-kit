// Reads one order out of a customer's message. A separate entry, because of the lists of places.

import { normalizeBangla } from "./health.js";
import { toEnglishDigits } from "./digits.js";
import { NAME_CLASSES, NAME_TITLES } from "./names-data.js";
import {
  ADDRESS_WORDS,
  CHATTER,
  COLOR_WORDS,
  GIVEN_NAMES,
  PLACE_WORDS,
  PRODUCT_WORDS,
} from "./packs/orders.js";
import { blank, readAmount, readPhone } from "./internal/order-numbers.js";
import { chooseArea, findPlaces, type PlaceHit } from "./internal/order-places.js";
import { tokenize, type Token } from "./internal/order-text.js";
import { soundKey } from "./sound.js";

export interface OrderField {
  /** What to use. Null when something is written but cannot be right, such as a phone number of 10 digits. */
  value: string | null;
  /** The words of the message it came from. */
  said: string;
  /** False when a person must look first. */
  sure: boolean;
  /** Other answers that are possible. */
  others: string[];
  /** Why it is not sure, or what else to know. In English. */
  why?: string;
}

export interface OrderArea extends OrderField {
  /** English name, as in DISTRICTS. */
  district: string;
  /** Upazila, police thana or part of the city, in English. */
  place?: string;
}

export type OrderPart = "name" | "phone" | "address" | "area" | "product" | "amount";

export interface OrderReading {
  name: OrderField | null;
  /** 11 digits: 01712345678. */
  phone: OrderField | null;
  /** The address as the customer wrote it. */
  address: OrderField | null;
  area: OrderArea | null;
  product: OrderField | null;
  /** The taka to collect, as a string of digits. */
  amount: OrderField | null;
  /** What to ask the customer for. */
  missing: OrderPart[];
  /** Everything was found, and all of it is sure. */
  ready: boolean;
  /** Text that fits nowhere, such as "Friday er moddhe chai". It may be a note for the courier. */
  rest: string[];
}

/** One order is short. A longer text is a whole chat, and the parts would be mixed up. */
export const LONGEST_ORDER = 4000;

type Label = "name" | "address" | "product" | "detail";

/** A run of words with no break in it. */
interface Piece {
  words: Token[];
  /** Which line of the message it is on. */
  line: number;
  label?: Label;
  /** It carries on from the labelled piece before it, on the same line. */
  follows?: Label;
  question: boolean;
}

const OWN =
  "(?:(?:customer|কাস্টমারের|amar|amr|আমার|my|her|his|or|ওর|তার|tar|full|পুরো|পূর্ণ|সম্পূর্ণ|delivery|ডেলিভারি|shipping|present)\\s+)*";
const LABELS = new RegExp(
  `(?<![\\p{L}\\p{M}])(?:` +
    `(${OWN}(?:product|prdct|prodact|item|প্রোডাক্ট|প্রডাক্ট|পণ্যের|পণ্য|পন্য)(?:\\s*(?:er|এর))?(?:\\s*(?:name|nam|নাম|code|কোড))?|order|অর্ডার)|` +
    `(size|সাইজ|colou?r|কালার|রং|qty|quantity|পরিমাণ|code|কোড)|` +
    `(${OWN}(?:address|adress|addres|addr|add|thikana|tikana|ঠিকানা|location|লোকেশন)|(?:area|এলাকা)(?=\\s*:))|` +
    `(${OWN}(?:name|nam|naam|নাম)(?:\\s+(?:ta|টা)\\s+(?:likhen|likhun|holo|hocche|লিখেন|লিখুন|হলো|হচ্ছে))?|প্রাপক|গ্রাহক|receiver|recipient|(?:to|customer|কাস্টমার)(?=\\s*:))` +
    `)(?![\\p{L}\\p{M}\\d])ঃ?[ \\t]*([:=\\-–]*)[ \\t]*`,
  "gu",
);
/** আমি পলাশ বলছি */
const I_AM =
  /(?<![\p{L}\p{M}])([\p{L}\p{M}]+(?:[ \t]+[\p{L}\p{M}]+)?)(?=[ \t]+(?:bolchi|bolsi|বলছি)(?![\p{L}\p{M}]))/gu;
const KINDS: readonly Label[] = ["product", "detail", "address", "name"];
/** "product ta", "order korte chai", "nam er": the word is part of a sentence. */
const NOT_A_LABEL =
  /^(?:ager|same|আগের|ta|ti|er|e|ki|ki[nr]|plz|pls|please|korte|korbo|korlam|korsi|confirm|dite|dibo|dilam|chai|nite|to|টা|টি|এর|এ|কি|করতে|করব|করবো|করলাম|কনফার্ম|দিতে|দিব|দিলাম|চাই)(?![\p{L}\p{M}])/u;

const TITLES = new Set([
  ...NAME_TITLES.split(" "),
  "md",
  "mst",
  "মো",
  "মোঃ",
  "মোসাঃ",
  "মোছাঃ",
  "মোছা",
  "মোসা",
]);
const NAMES = [...GIVEN_NAMES, ...NAME_CLASSES.flatMap((c) => c.forms.split(/\s+/))];
const NAME_WORDS = new Set(NAMES);
/** Short ones must be spelled as in the list: by sound alone, চেক is শেখ. */
const NAME_SOUNDS = new Set(NAMES.map(soundKey).filter((k) => k.length > 3));
const SIZE = /^(?:xs|s|m|l|xl|xxl|xxxl|2xl|3xl)$/;
const UNIT =
  /^(?:ta|ti|pcs?|pis|pieces?|joda|jora|sets?|box|pack|kg|gm|gram|liter|litre|ml|inch|gb|goj|টা|টি|পিস|জোড়া|সেট|বক্স|প্যাক|প্যাকেট|কেজি|গ্রাম|লিটার|মিলি|গজ|ইঞ্চি)$/;
const COUNTED =
  /^(?:one|two|three|four|(?:ek|ak|dui|du|tin|char|pach)(?:ta|ti)|(?:এক|দুই|দু|তিন|চার|পাঁচ|ছয়|দশ)(?:টা|টি|টো))$/;
const ASKS = /^(?:out|nai|নাই|koto|kto|কত|available|hobe|jabe|হবে|যাবে|kobe|কবে)$/;
/** "Dhakar baire delivery den?" does not say where the parcel goes. */
const OUTSIDE_DHAKA =
  /(?<![\p{L}\p{M}])(?:(?:dhakar?|ঢাকার?)\s+(?:baire|bahire|bairey|vitore?|bhitore?|বাইরে|বাহিরে|ভিতরে|ভেতরে)|(?:inside|outside)\s+dhaka)(?![\p{L}\p{M}])/gu;
/** Small words that belong inside the name of a thing: "alta er boxes", "mug with lid". */
const JOINS =
  /^(?:note|er|r|এর|e|to|and|ar|আর|ও|এবং|with|in|for|of|on|to|a|mobile|phone|মোবাইল|ফোন)$/;
const NO_DETAIL =
  /^(?:sadar|shodor|সদর|thana|থানা|upa?[zj]ill?a|উপজেলা|jela|[zj]ill?a|জেলা|dist|district|basa|basha|bari|house|বাসা|বাড়ি|dohs|kotwali|kotowali|কোতোয়ালি|কোতোয়ালী|কোতয়ালী)$/;
const FROM = /^(?:theke|থেকে|thaki|থাকি|thake)$/;
const WHERE = /^(?:theke|থেকে|thaki|থাকি|thake|e|te|এ|তে|deliver|to|pathan|pathaien|পাঠান)$/;

/**
 * Read a customer's message, in Bangla, Banglish or English, and fill in the order: name, phone,
 * address, area, product and amount. It works from lists and rules, with no AI and no internet.
 *
 * A field with `sure: false` needs a person, and `missing` lists what the customer still has to be
 * asked. A field that is sure can still be wrong: docs/orders.md says how often.
 *
 * @example
 * readOrder("nam Rakib, Savar Dhaka, 01712345678, kalo shirt XL 1 ta, 850 tk").area.value
 * // "Savar, Dhaka"
 */
export function readOrder(message: string): OrderReading {
  if (typeof message !== "string") throw new TypeError("readOrder expects a string");
  if (message.length > LONGEST_ORDER)
    throw new RangeError(`Give one order at a time, up to ${LONGEST_ORDER} characters`);
  const text = normalizeBangla(message)
    .replace(/\r\n?/g, "\n")
    .replace(/[\uFE0F\u200B\u200E\u200F*_]|\p{Extended_Pictographic}/gu, " ");
  // The same length as the text, so that a place in one is the same place in the other.
  let t = toEnglishDigits(text)
    .replace(/[A-Z]/g, (c) => c.toLowerCase())
    // নামঃ is নাম:
    .replace(/ঃ(?![\p{L}\p{M}])/gu, ":");

  t = t.replace(OUTSIDE_DHAKA, (m) => " ".repeat(m.length));
  const phone = readPhone(text, t);
  for (const s of phone.spans) t = blank(t, s);
  const amount = readAmount(text, t);
  for (const s of amount.spans) t = blank(t, s);

  const pieces = split(t);
  const draft: Draft = { names: [], address: [], product: [], rest: [], questions: [] };
  const named = new Set<Token>();
  for (const p of pieces) if (p.label === "name") takeName(p, draft, named, pieces);
  const tokens = pieces.flatMap((p) => p.words);
  const hits = findPlaces(tokens).filter(
    (h) => !tokens.slice(h.from, h.to).some((w) => named.has(w)),
  );
  const places = new Map<Token, PlaceHit>();
  const addressed = new Set(pieces.filter((p) => p.label === "address").flatMap((p) => p.words));
  const asking = new Set(pieces.filter(isQuestion).flatMap((p) => p.words));
  const area = chooseArea(hits, tokens, addressed);
  if (area?.sure && area.hits.every((h) => asking.has(tokens[h.from]!)))
    Object.assign(area, { sure: false, why: "It is only named in a question" });
  for (const h of area?.hits ?? []) for (const w of tokens.slice(h.from, h.to)) places.set(w, h);
  pieces.forEach((p, i) => {
    const next = pieces[i + 1];
    // "5/A, Hatkhola road" and "7/A Lake Circus, Kalabagan"
    const number = p.words.findIndex((w, k) => k > 0 && !w.glued);
    if (
      !p.label &&
      /^\d/.test(p.words[0]!.t) &&
      (number < 0 ||
        (/\//.test(t.slice(p.words[0]!.start, p.words[number]!.start)) &&
          !p.words.some(isGoods))) &&
      next?.line === p.line &&
      next.words.some((w) => isAddress(w, places))
    )
      p.follows = "address";
    if (p.label !== "name") sort(p, draft, places);
  });

  const cut = (words: readonly Token[]): string =>
    text.slice(words[0]!.start, end(text, words)).replace(/\s+/g, " ").trim();
  const name = chooseName(draft, cut);
  const product = makeProduct(draft, cut);
  neighbours(draft);
  const address = makeAddress(draft, cut, places, area?.sure ?? false);
  const reading = {
    name,
    phone: phone.field,
    address,
    area: area && makeArea(area, tokens, cut),
    product,
    amount: amount.field,
  };
  const parts = Object.entries(reading) as [OrderPart, OrderField | null][];
  const missing = parts.filter(([, f]) => !f || f.value === null).map(([k]) => k);
  return {
    ...reading,
    missing,
    ready: missing.length === 0 && parts.every(([, f]) => f!.sure),
    rest: draft.rest.map((r) => cut(r.words)),
  };
}

/** The end of the last word, with a bracket or a slash that belongs to it: "Bashundhara R/A)". */
function end(text: string, words: readonly Token[]): number {
  const last = words[words.length - 1]!.end;
  const open = text.slice(words[0]!.start, last).includes("(");
  return open && text[last] === ")" ? last + 1 : last;
}

interface Draft {
  names: { words: Token[]; score: number; sure: boolean; line: number }[];
  /** `loose`: words that only stood next to a place. */
  address: { words: Token[]; line: number; loose?: boolean }[];
  product: { words: Token[]; sure: boolean; labelled: boolean; line: number }[];
  rest: { words: Token[]; line: number }[];
  /** "saree ta ki available?" may be the only place where the goods are named. */
  questions: Token[][];
}

const isQuestion = (p: Piece): boolean =>
  p.question || p.words.some((w) => /^(?:koto|কত)$/.test(w.t));

/** "মো: রাসেল", "size: L" and "thana: Savar" are not two parts, but "Savar: Rakib" is. */
const keepColons = (line: string): string =>
  line.replace(/([\p{L}\p{M}]+)([ \t]*):/gu, (all, word: string, gap: string) =>
    TITLES.has(word) || ADDRESS_WORDS.has(word) || DETAIL_WORD.test(word) ? `${word}${gap} ` : all,
  );
const DETAIL_WORD = /^(?:size|সাইজ|colou?r|কালার|রং|qty|quantity|পরিমাণ|code|কোড|ps)$/;

/** Cuts the message at line ends, commas, taken-out numbers and labels. */
function split(t: string): Piece[] {
  const cuts: { at: number; to: number; label: Label }[] = [];
  for (const m of t.matchAll(LABELS)) {
    const label = KINDS[m.slice(1, 5).findIndex((x) => x !== undefined)]!;
    const to = m.index + m[0].length;
    const starts = /(?:^|[\n,;।|.?])\s*$/.test(t.slice(Math.max(0, m.index - 4), m.index));
    const marked = m[5] !== "";
    if (!marked && NOT_A_LABEL.test(t.slice(to, to + 12))) continue;
    // "order" and "size" are ordinary words, unless a sign or a new line follows.
    if (!marked && (label === "detail" || /^(?:order|অর্ডার)/.test(m[0])) && t[to] !== "\n")
      continue;
    if (label === "detail" && !starts) continue;
    cuts.push({ at: m.index, to, label });
  }
  for (const m of t.matchAll(I_AM)) {
    const at = m.index + m[0].length - m[1]!.length;
    if (!FROM.test(m[1]!.split(/\s+/).pop()!)) cuts.push({ at, to: at, label: "name" });
  }
  cuts.sort((a, b) => a.at - b.at);
  const pieces: Piece[] = [];
  let line = 0;
  const run = (from: number, until: number, label?: Label): void => {
    let first = true;
    for (const part of t.slice(from, until).matchAll(/[^\n]+|\n+/g)) {
      if (part[0].startsWith("\n")) {
        line++;
        first &&= pieces[pieces.length - 1]?.label === undefined;
        label = first ? label : undefined;
        continue;
      }
      let at = from + part.index;
      let carry: Label | undefined;
      for (const bit of keepColons(part[0]).split(
        /([,;।|?!]+|(?<!(?:^|\n)\s*\d{1,2})(?<=\d)\.(?=\s)|:(?=\s)|(?<!(?<![\p{L}\p{M}\d])(?:মো|মোছা|মোসা|মি|ডা|ড|নং|md|mr|mrs|mst|dr|no|st|eng|adv|vill|dist|sec|rd|apt|tk|mob|phn|p\.o|[a-df-z\d]))\.(?=\s|$)| \/ )/u,
      )) {
        const words = tokenize(bit).map((w) => ({ ...w, start: w.start + at, end: w.end + at }));
        at += bit.length;
        if (/^\?/.test(bit) && pieces.length) pieces[pieces.length - 1]!.question = true;
        // A new sentence is a new subject.
        if (/^[.।!]/.test(bit)) carry = undefined;
        if (words.length === 0) continue;
        words[0]!.first = true;
        pieces.push({ words, line, label, follows: carry, question: false });
        carry = label ?? carry;
        label = undefined;
        first = false;
      }
    }
  };
  let at = 0;
  let label: Label | undefined;
  for (const c of cuts) {
    if (c.at < at) continue;
    run(at, c.at, label);
    [at, label] = [c.label === "detail" ? c.at : c.to, c.label];
  }
  run(at, t.length, label);
  return pieces;
}

const known = (w: Token): boolean =>
  NAME_WORDS.has(w.t) || NAME_SOUNDS.has(soundKey(w.t)) || TITLES.has(w.t);
const isAddress = (w: Token, places: ReadonlyMap<Token, PlaceHit>): boolean =>
  ADDRESS_WORDS.has(w.t) || places.has(w);
/** shirt, and shirts */
const isThing = (w: Token): boolean =>
  PRODUCT_WORDS.has(w.t) || PRODUCT_WORDS.has(w.t.replace(/s$|টা$|টি$|গুলো$/, ""));
const isGoods = (w: Token): boolean => isThing(w) || COLOR_WORDS.has(w.t);

/** Takes greetings and "nibo", "lagbe", "diben" off both ends. */
function trim(words: readonly Token[], keep: (w: Token) => boolean = () => false): Token[] {
  let [a, b] = [0, words.length];
  const loose = (w: Token): boolean => CHATTER.has(w.t) && !keep(w);
  while (a < b && loose(words[a]!)) {
    // "mobile stand", but not "mobile number"
    const next = words[a + 1];
    if (/^(?:mobile|phone|মোবাইল|ফোন)$/.test(words[a]!.t) && next && !CHATTER.has(next.t)) break;
    if (/^(?:one|টি)$/.test(words[a]!.t) && next && isThing(next)) break;
    a++;
  }
  while (b > a && loose(words[b - 1]!)) {
    if (words[b - 1]!.glued && b - 1 > a) break;
    // "2 ta" keeps its ta.
    if (UNIT.test(words[b - 1]!.t) && /^\d+$/.test(words[b - 2]?.t ?? "")) break;
    b--;
  }
  return words.slice(a, b);
}

/** A labelled name ends where something else starts. What follows becomes a piece of its own. */
function takeName(p: Piece, draft: Draft, named: Set<Token>, pieces: Piece[]): void {
  const words = [...p.words];
  while (words.length && CHATTER.has(words[0]!.t) && !known(words[0]!)) words.shift();
  let n = 0;
  for (const w of words) {
    const stop =
      /^\d/.test(w.t) ||
      (n > 0 &&
        ((CHATTER.has(w.t) && !known(w)) ||
          ADDRESS_WORDS.has(w.t) ||
          // সবুজ is a colour, and in "মোঃ সবুজ মিয়া" a name.
          (isGoods(w) && !TITLES.has(words[n - 1]!.t))));
    if (stop || n === 6) break;
    n++;
  }
  // "nam Sumon Chandpur": a place that is nobody's name ends the name too.
  const hit = findPlaces(words.slice(0, n)).find((h) => h.from > 0 && !h.weak && h.weight === 1);
  if (hit && !words.slice(hit.from, n).some(known)) n = hit.from;
  const name = words.slice(0, n);
  if (n) {
    draft.names.push({ words: name, score: 100, sure: true, line: p.line });
    for (const w of name) named.add(w);
  }
  const left = words.slice(n);
  p.words = name;
  if (left.length) pieces.splice(pieces.indexOf(p) + 1, 0, { ...p, words: left, label: undefined });
}

/** Puts the words of a piece where they belong. */
function sort(p: Piece, draft: Draft, places: ReadonlyMap<Token, PlaceHit>): void {
  const { words } = p;
  if (words.length === 0) return;
  const address = (w: Token): boolean => isAddress(w, places);
  if (p.label === "address") {
    // An unpunctuated message goes on: "thikana Savar 2 ta shirt nibo".
    const stop = words.findIndex((w, i) => i > 0 && isGoodsStart(words, i) && !address(w));
    const own = stop < 0 ? words : words.slice(0, stop);
    const mine = trim(own, address);
    if (mine.length) draft.address.push({ words: mine, line: p.line });
    if (stop > 0) sort({ ...p, words: words.slice(stop), label: undefined }, draft, places);
    return;
  }
  if (p.label === "product" || p.label === "detail") {
    const mine = trim(words, isGoods);
    if (mine.length) draft.product.push({ words: mine, sure: true, labelled: true, line: p.line });
    return;
  }
  const strong = words.some(address);
  if (
    p.follows === "product" &&
    !strong &&
    !words.some(isGoods) &&
    words.every((w) => !/\d/.test(w.t)) &&
    words.length > 1 &&
    words.some(known)
  )
    return sort({ ...p, follows: undefined }, draft, places);
  if (p.follows === "address" && !strong && isGoodsStart(words, 0))
    return sort({ ...p, follows: undefined }, draft, places);
  if (p.follows === "address" && !(words.some(isGoods) && !strong)) {
    draft.address.push({ words, line: p.line });
    return;
  }
  const goods = words.some((w, i) => isThing(w) || isGoodsStart(words, i));
  if (p.follows === "product" && !strong) {
    const mine = trim(words, isGoods);
    if (mine.length) draft.product.push({ words: mine, sure: true, labelled: true, line: p.line });
    return;
  }
  if (p.question && !strong && words.some((w) => ASKS.test(w.t) || w.t === "ki" || w.t === "কি")) {
    const mine = trim(
      words.filter((w) => !ASKS.test(w.t)),
      isGoods,
    );
    if (mine.some((w) => isThing(w))) draft.questions.push(mine);
    return;
  }
  if (strong) {
    // "Natore baby walker red": the colour says that goods follow the place.
    const coloured = words.some((w) => COLOR_WORDS.has(w.t) && !places.has(w));
    const plain = !words.some((w) => ADDRESS_WORDS.has(w.t));
    return sortAddress(p, draft, places, goods || (coloured && plain));
  }
  if (goods || words.some((w) => COLOR_WORDS.has(w.t))) {
    if (words.some((w) => /^(?:koto|কত)$/.test(w.t))) {
      const mine = trim(
        words.filter((w) => !ASKS.test(w.t)),
        isGoods,
      );
      if (mine.some((w) => isThing(w))) draft.questions.push(mine);
      return;
    }
    // "send 1 shirt to Rezwana Karim", "1 ta pathaien Rony": a name after the last word of the order
    const to = words.findIndex((w, i) => {
      const next = words.slice(i + 1);
      if (!CHATTER.has(w.t) || i === 0 || next.length === 0 || next.length > 4) return false;
      return (
        next.every((x) => !isGoods(x) && !/\d/.test(x.t)) &&
        (w.t === "to" ? next.some(known) : next.every(known))
      );
    });
    if (to > 0) {
      sort({ ...p, words: words.slice(0, to) }, draft, places);
      return sort({ ...p, words: words.slice(to + 1) }, draft, places);
    }
    const mine = trim(words, isGoods);
    // "Hilsha 2 kg": a count makes any word the goods.
    const real =
      mine.some((w) => isThing(w)) ||
      (words.some((_, i) => isGoodsStart(words, i)) && !isDetail(mine));
    if (mine.length) draft.product.push({ words: mine, sure: real, labelled: false, line: p.line });
    return;
  }
  const me = words.findIndex((w) => /^(?:ami|আমি|this|im)$/.test(w.t));
  const mine = trim(words, known);
  if (mine.length === 0) return;
  const spelled = mine.every((w) => !/\d/.test(w.t) && !PLACE_WORDS.has(w.t));
  if (spelled && mine.length <= 5 && !mine.some((w) => CHATTER.has(w.t) && !known(w))) {
    const count = mine.filter(known).length;
    const score =
      count * 3 +
      (me >= 0 && me < words.indexOf(mine[0]!) ? 4 : 0) +
      (mine.length === 2 || mine.length === 3 ? 1 : 0);
    draft.names.push({ words: mine, score, sure: score >= 3, line: p.line });
  } else if (p.follows === undefined && /\d/.test(mine.map((w) => w.t).join(""))) {
    // "Xiaomi charger 33w", "PS5 DualSense": a model number, or part of an address.
    draft.product.push({ words: mine, sure: false, labelled: false, line: p.line });
  } else if (!p.question) draft.rest.push({ words: mine, line: p.line });
}

/** "2 ta", "ekta", "size XL": the goods start here. */
function isGoodsStart(words: readonly Token[], i: number): boolean {
  const [w, next] = [words[i]!.t, words[i + 1]?.t ?? ""];
  return (
    (/^\d+$/.test(w) && UNIT.test(next)) ||
    COUNTED.test(w) ||
    isThing(words[i]!) ||
    /^(?:size|সাইজ|code|কোড)$/.test(w) ||
    (SIZE.test(w) && /^(?:size|সাইজ)$/.test(next))
  );
}

/** A piece with a place in it may also hold the name or the goods. */
function sortAddress(
  p: Piece,
  draft: Draft,
  places: ReadonlyMap<Token, PlaceHit>,
  goods: boolean,
): void {
  const { words } = p;
  const address = (w: Token): boolean => isAddress(w, places);
  let a = words.findIndex(address);
  let b = words.length - 1;
  while (!address(words[b]!)) b--;
  const again = (part: readonly Token[]): void => {
    if (part.length) sort({ ...p, words: [...part], follows: undefined }, draft, places);
  };
  if (goods) {
    // Keep only the unbroken run of address words, with the numbers between them.
    b = a;
    for (let i = a + 1; i < words.length; i++) {
      if (isGoodsStart(words, i) && !address(words[i]!)) break;
      if (address(words[i]!) || (/^\d/.test(words[i]!.t) && i === b + 1)) b = i;
    }
  } else {
    const from = words.findIndex((w, i) => i > b && FROM.test(w.t));
    const only = words.every((w) => !ADDRESS_WORDS.has(w.t));
    const before = words.slice(0, a);
    const after = words.slice(b + 1);
    if (from < 0 && !after.some((w) => WHERE.test(w.t)) && !(only && after.some(known))) {
      // "Banani road 17 house 40", "Tongi college gate": what comes after belongs to it too.
      while (
        b + 1 < words.length &&
        (words[b + 1]!.glued || !CHATTER.has(words[b + 1]!.t)) &&
        !(only && known(words[b + 1]!))
      )
        b++;
    }
    // "Kazir Dewri", "hospital road", "purbo para": the words in front belong to it, but a name does not.
    if (!before.some(known) || !only) {
      const joins = (i: number): boolean =>
        i > 0 && /^(?:e|er|এ|এর)$/.test(words[i]!.t) && !CHATTER.has(words[i - 1]!.t);
      // "Sher e Bangla hall"
      while (a > 0 && (!CHATTER.has(words[a - 1]!.t) || joins(a - 1))) a--;
    }
  }
  const mine = trim(words.slice(a, b + 1), address);
  draft.address.push({ words: mine, line: p.line });
  again(words.slice(0, a));
  again(words.slice(b + 1));
}

function chooseName(draft: Draft, cut: (w: readonly Token[]) => string): OrderField | null {
  // With nothing else to go by, the last one: "kal bolechilam na? ... Tomal".
  const best = [...draft.names].reverse().sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  const rivals = draft.names.filter((n) => n !== best);
  const goods = draft.product.some((g) => g.sure) || draft.product.some((g) => g.labelled);
  // Words that nobody was seen to be called may be the goods.
  if (!goods)
    for (const r of rivals.filter((r) => r.score < 3))
      draft.product.push({ ...r, sure: false, labelled: false });
  else draft.rest.push(...rivals);
  const clash = rivals.some((r) => r.score >= 3 && r.score > best.score - 3 && best.score < 100);
  const sure = !clash && (best.sure || (goods && rivals.length === 0));
  const words = best.words.filter(
    (w, i) => !(i === 0 && best.words.length > 1 && /^(?:mr|mrs|ms|miss|জনাব)$/.test(w.t)),
  );
  return {
    value: cut(words),
    said: cut(best.words),
    sure,
    others: clash ? rivals.filter((r) => r.score >= 3).map((r) => cut(r.words)) : [],
    ...(sure ? {} : { why: clash ? "Two names are given" : "Nothing says that this is the name" }),
  };
}

function makeProduct(draft: Draft, cut: (w: readonly Token[]) => string): OrderField | null {
  const labelled = draft.product.some((g) => g.labelled);
  let goods = draft.product;
  if (!labelled && goods.some((g) => g.sure)) {
    draft.rest.push(...goods.filter((g) => !g.sure && !isDetail(g.words)));
    goods = goods.filter((g) => g.sure || isDetail(g.words));
  }
  let asked = false;
  const named = goods.some(
    (g) =>
      /^(?:3|three|থ্রি) (?:piece|pis|pice|পিস)/.test(g.words.map((w) => w.t).join(" ")) ||
      g.words.some((w) => !COUNTED.test(w.t) && !UNIT.test(w.t) && !/^\d+$/.test(w.t)),
  );
  if (!named || (!labelled && draft.questions.length > 0 && !goods.some((g) => g.sure))) {
    if (draft.questions.length) asked = true;
    goods = draft.questions
      .map((words) => ({ words, sure: false, labelled: false, line: 0 }))
      .concat(goods);
    if (!asked) {
      draft.rest.push(...goods);
      return null;
    }
  }
  goods = [...goods].sort((a, b) => a.words[0]!.start - b.words[0]!.start);
  const value = goods.map((g) => tidy(g.words).map(cut).join(" ")).join(", ");
  const said = goods.map((g) => cut(g.words)).join(", ");
  // "ager bar er moto 2 ta" points to an order that is not in this message.
  const before =
    !labelled && /(?<![\p{L}\p{M}])(?:moto|motoi|মতো|মতোই|মত)(?![\p{L}\p{M}])/u.test(said);
  const sure = !asked && !before && (labelled || goods.some((g) => g.sure));
  const why = asked
    ? "The customer only asked about it"
    : before
      ? "It points to something said before"
      : "Nothing says that this is the product";
  return { value, said, sure, others: [], ...(sure ? {} : { why }) };
}

/** "2 ta genji nibo ekta kalo" without the nibo, in runs that stand together in the message. */
function tidy(words: readonly Token[]): Token[][] {
  const runs: Token[][] = [[]];
  words.forEach((w, i) => {
    const particle = /^(?:ta|ti|টা|টি)$/.test(w.t);
    const counted = /^\d+$/.test(words[i - 1]?.t ?? "");
    const drop = particle
      ? !counted && i > 0
      : CHATTER.has(w.t) && !w.glued && i > 0 && !JOINS.test(w.t);
    if (drop) runs.push([]);
    else runs[runs.length - 1]!.push(w);
  });
  return runs.filter((run) => run.length > 0);
}

/** Only a size, a colour or a count. */
const isDetail = (words: readonly Token[]): boolean =>
  words.every(
    (w) =>
      COLOR_WORDS.has(w.t) ||
      SIZE.test(w.t) ||
      UNIT.test(w.t) ||
      COUNTED.test(w.t) ||
      CHATTER.has(w.t) ||
      /^(?:\d+|size|সাইজ|colou?r|কালার|রং|রঙের)$/.test(w.t),
  );

/** "Lohajang, Mawa": a word that fits nowhere, on the line of an address and next to it, is part of it. */
function neighbours(draft: Draft): void {
  const all = [
    ...new Set([...draft.address, ...draft.names, ...draft.product, ...draft.rest]),
  ].sort((a, b) => a.words[0]!.start - b.words[0]!.start);
  draft.rest = draft.rest.filter((r) => {
    const i = all.indexOf(r);
    const near = [all[i - 1], all[i + 1]].some(
      (x) => x && x.line === r.line && draft.address.includes(x),
    );
    const place = r.words.some((w) => PLACE_WORDS.has(w.t));
    if (!near || (!place && r.words.some((w) => CHATTER.has(w.t) || known(w)))) return true;
    draft.address.push({ ...r, loose: !place });
    return false;
  });
}

function makeAddress(
  draft: Draft,
  cut: (w: readonly Token[]) => string,
  places: ReadonlyMap<Token, PlaceHit>,
  settled: boolean,
): OrderField | null {
  const parts = [...draft.address].sort((a, b) => a.words[0]!.start - b.words[0]!.start);
  if (parts.length === 0) return null;
  const value = parts.map((p) => cut(p.words)).join(", ");
  const words = parts.flatMap((p) => p.words);
  // "Mirpur 10" and "basa Savar" do not lead to a door.
  const exact = words.some(
    (w, i) =>
      !parts.some((p) => p.loose && p.words.includes(w)) &&
      !places.has(w) &&
      !CHATTER.has(w.t) &&
      !NO_DETAIL.test(w.t) &&
      !(/^\d+$/.test(w.t) && i > 0 && places.has(words[i - 1]!)),
  );
  // A house, a road, a number or a known place, and not only words that stood next to one.
  const firm = parts.some(
    (p) =>
      !p.loose &&
      p.words.some((w) => isAddress(w, places) || PLACE_WORDS.has(w.t) || /^\d/.test(w.t)),
  );
  const why = !exact
    ? "No house, road or village is given"
    : !firm
      ? "It names no place that is known"
      : !settled
        ? "The area is not clear"
        : undefined;
  return { value, said: value, sure: !why, others: [], ...(why ? { why } : {}) };
}

function makeArea(
  area: NonNullable<ReturnType<typeof chooseArea>>,
  tokens: readonly Token[],
  cut: (w: readonly Token[]) => string,
): OrderArea {
  const { district, name, sure, others, why, hits } = area;
  return {
    value: name && name !== district ? `${name}, ${district}` : district,
    said: hits.map((h) => cut(tokens.slice(h.from, h.to))).join(", "),
    sure,
    others,
    ...(why ? { why } : {}),
    district,
    ...(name ? { place: name } : {}),
  };
}
