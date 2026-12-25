import { WORDS_0_99 } from "./data.js";
import { WORD_VARIANTS } from "./variants.js";

const BASE = new Map<string, number>();
WORDS_0_99.forEach((w, i) => BASE.set(w, i));
for (const [w, v] of Object.entries(WORD_VARIANTS)) BASE.set(w, v);

/** In quarters: সাড়ে তিন is 14, দেড় is 6. সোয়া and পৌনে also stand alone before লাখ. */
const PARTS = new Map(
  [
    ["সাড়ে", 2n],
    ["সোয়া", 1n],
    ["সওয়া", 1n],
    ["পৌনে", -1n],
  ].map(([w, n]) => [(w as string).normalize("NFC"), n as bigint]),
);
const HALVES = new Map(
  [
    ["দেড়", 6n],
    ["আড়াই", 10n],
  ].map(([w, n]) => [(w as string).normalize("NFC"), n as bigint]),
);

const HUNDRED_WORDS = new Set(["শত", "শো", "শ", "শতো"]);
const SCALES: Record<string, bigint> = {
  হাজার: 1_000n,
  লক্ষ: 100_000n,
  লাখ: 100_000n,
  কোটি: 10_000_000n,
};
const NEGATIVE = new Set(["ঋণাত্মক", "মাইনাস", "বিয়োগ"]);
const POINT = new Set(["দশমিক", "পয়েন্ট"]);
const ONLY = new Set(["মাত্র"]);
const TAKA = "টাকা";
const POISHA = "পয়সা";
const CONNECTORS = new Set(["এবং", "ও"]);

/** Split "একশো" / "দুইশত" style compounds into number word + hundred word. */
function splitToken(token: string): string[] {
  if (BASE.has(token) || HUNDRED_WORDS.has(token) || token in SCALES) return [token];
  for (const h of ["শত", "শতো", "শো", "শ"]) {
    if (token.endsWith(h)) {
      const head = token.slice(0, -h.length);
      if (BASE.has(head) || HALVES.has(head)) return [head, h];
    }
  }
  return [token];
}

/** The value in quarters, so that সাড়ে and পৌনে stay exact. */
function wordsToQuarters(tokens: string[]): bigint {
  if (tokens.length === 0) throw new SyntaxError("No number words found");
  // Highest scale first: everything before the last কোটি multiplies কোটি.
  const croreAt = tokens.lastIndexOf("কোটি");
  if (croreAt >= 0) {
    const head = tokens.slice(0, croreAt);
    const tail = tokens.slice(croreAt + 1);
    const crores = head.length ? wordsToQuarters(head) : 4n;
    return crores * 10_000_000n + (tail.length ? wordsToQuarters(tail) : 0n);
  }
  let total = 0n;
  let current: bigint | null = null;
  let part: bigint | null = null;
  let lastScale = Infinity;
  const take = (t: string): bigint => {
    if (current === null && part === 2n) throw new SyntaxError(`A number must come before "${t}"`);
    const n = current ?? 4n + (part ?? 0n);
    current = part = null;
    return n;
  };
  for (const t of tokens) {
    const base = BASE.get(t);
    const quarters = base === undefined ? HALVES.get(t) : BigInt(base) * 4n + (part ?? 0n);
    if (quarters !== undefined) {
      if (current !== null || (part !== null && (base === undefined || base === 0)))
        throw new SyntaxError(`Unexpected number word "${t}"`);
      current = quarters;
      part = null;
      continue;
    }
    if (PARTS.has(t)) {
      if (current !== null || part !== null) throw new SyntaxError(`Unexpected "${t}"`);
      part = PARTS.get(t) as bigint;
      continue;
    }
    if (HUNDRED_WORDS.has(t)) {
      if (lastScale <= 100) throw new SyntaxError(`Unexpected "${t}"`);
      total += take(t) * 100n;
      lastScale = 100;
      continue;
    }
    const scale = SCALES[t];
    if (scale !== undefined) {
      if (Number(scale) >= lastScale) throw new SyntaxError(`"${t}" is out of order`);
      total += take(t) * scale;
      lastScale = Number(scale);
      continue;
    }
    throw new SyntaxError(`Unknown word "${t}"`);
  }
  if (part !== null) throw new SyntaxError("Missing number after সাড়ে, সোয়া or পৌনে");
  return total + (current ?? 0n);
}

function wordsToInteger(tokens: string[]): bigint {
  const quarters = wordsToQuarters(tokens);
  if (quarters % 4n !== 0n) throw new SyntaxError("Expected a whole number");
  return quarters / 4n;
}

export interface FromWordsResult {
  /** Exact decimal string, e.g. "1250000", "-12.05" or "1250.50". */
  value: string;
  /** The same value as a number, when it fits exactly; otherwise undefined. */
  number: number | undefined;
}

/** Build a money result from taka and poisha, always with two decimal places. */
function moneyResult(negative: boolean, taka: bigint, poisha: bigint): FromWordsResult {
  const total = taka * 100n + poisha;
  const signed = negative && total !== 0n ? -total : total;
  const abs = signed < 0n ? -signed : signed;
  const value = `${signed < 0n ? "-" : ""}${abs / 100n}.${(abs % 100n)
    .toString()
    .padStart(2, "0")}`;
  const asNumber = Number(value);
  const exact =
    abs <= BigInt(Number.MAX_SAFE_INTEGER) &&
    Number.isFinite(asNumber) &&
    BigInt(Math.round(asNumber * 100)) === signed;
  return { value, number: exact ? asNumber : undefined };
}

function hasPoint(tokens: string[]): boolean {
  return tokens.some((t) => POINT.has(t));
}

/**
 * Read Bangla number words back into a number. Accepts the canonical spellings plus common
 * variants (আঠাশ, বায়ান্ন, লাখ, একশো, দুইশত), সাড়ে, সোয়া, পৌনে, দেড় and আড়াই, negatives, দশমিক decimals, and ignores মাত্র.
 *
 * Also reads cheque-style money: `<taka words> টাকা <poisha words> পয়সা [মাত্র]`, poisha on
 * their own, and an optional এবং or ও between the two parts. Money always comes back with
 * two decimal places, so 1250 taka 5 poisha is "1250.05".
 *
 * @example fromWords("বারো লক্ষ পঞ্চাশ হাজার").value // "1250000"
 * @example fromWords("একশো এক").number // 101
 * @example fromWords("সাড়ে তিন লাখ").value // "350000"
 * @example fromWords("এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র").value // "1250.50"
 */
export function fromWords(text: string): FromWordsResult {
  if (typeof text !== "string") throw new TypeError("fromWords expects a string");
  let raw = text
    .normalize("NFC")
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, "")
    .replace(/[,।]/g, " ")
    .split(/\s+/)
    .filter((t) => t && t !== "")
    .flatMap(splitToken);

  let negative = false;
  if (raw[0] && NEGATIVE.has(raw[0])) {
    negative = true;
    raw = raw.slice(1);
  }

  const takaAt = raw.flatMap((t, i) => (t === TAKA ? [i] : []));
  if (takaAt.length > 1) throw new SyntaxError("More than one টাকা");
  const poishaAt = raw.indexOf(POISHA);

  if (poishaAt >= 0) {
    if (takaAt.length === 1 && (takaAt[0] as number) > poishaAt) {
      throw new SyntaxError("টাকা must come before পয়সা");
    }
    const after = raw.slice(poishaAt + 1);
    const stray = after.find((t) => !ONLY.has(t));
    if (stray !== undefined) throw new SyntaxError(`Unexpected word after পয়সা: "${stray}"`);

    const takaTokens = takaAt.length === 1 ? raw.slice(0, takaAt[0] as number) : [];
    let poishaTokens =
      takaAt.length === 1 ? raw.slice((takaAt[0] as number) + 1, poishaAt) : raw.slice(0, poishaAt);

    // A connector is allowed only between the taka part and the poisha part.
    if (takaAt.length === 1) {
      while (poishaTokens[0] && CONNECTORS.has(poishaTokens[0]))
        poishaTokens = poishaTokens.slice(1);
    }

    if (hasPoint(takaTokens) || hasPoint(poishaTokens)) {
      throw new SyntaxError("দশমিক cannot be mixed with পয়সা");
    }
    if (poishaTokens.length === 0) throw new SyntaxError("Missing poisha words");

    const taka = takaTokens.length ? wordsToInteger(takaTokens) : 0n;
    const poisha = wordsToInteger(poishaTokens);
    if (poisha > 99n) throw new SyntaxError(`পয়সা must be 0 to 99, got ${poisha}`);
    return moneyResult(negative, taka, poisha);
  }

  if (takaAt.length === 1) {
    // Receipts also put it first: টাকা এক হাজার মাত্র.
    if (takaAt[0] === 0) raw = [...raw.slice(1).filter((t) => !ONLY.has(t)), TAKA];
    const at = raw.indexOf(TAKA);
    const takaTokens = raw.slice(0, at);
    const after = raw.slice(at + 1);
    const stray = after.find((t) => !ONLY.has(t));
    if (stray !== undefined) throw new SyntaxError(`Unexpected word after টাকা: "${stray}"`);
    if (takaTokens.length === 0) throw new SyntaxError("No number words found");
    const quarters = wordsToQuarters(takaTokens);
    return moneyResult(negative, quarters / 4n, (quarters % 4n) * 25n);
  }

  raw = raw.filter((t) => !ONLY.has(t));
  const pointAt = raw.findIndex((t) => POINT.has(t));
  const intTokens = pointAt >= 0 ? raw.slice(0, pointAt) : raw;
  const fracTokens = pointAt >= 0 ? raw.slice(pointAt + 1) : [];
  if (pointAt >= 0 && fracTokens.length === 0) throw new SyntaxError("Missing digits after দশমিক");
  const quarters = pointAt >= 0 ? wordsToInteger(intTokens) * 4n : wordsToQuarters(intTokens);
  const integer = quarters / 4n;
  const digits = fracTokens
    .map((t) => {
      const d = BASE.get(t);
      if (d === undefined || d > 9)
        throw new SyntaxError(`Expected a single digit after দশমিক, got "${t}"`);
      return String(d);
    })
    .join("");
  const fraction = digits || (["", "25", "5", "75"][Number(quarters % 4n)] as string);
  const isZero = integer === 0n && /^0*$/.test(fraction);
  const value = `${negative && !isZero ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}`;
  const asNumber = Number(value);
  const exact =
    fraction === ""
      ? integer <= BigInt(Number.MAX_SAFE_INTEGER)
      : value.replace(/0+$/, "").replace(/\.$/, "") === String(asNumber);
  return { value, number: exact ? asNumber : undefined };
}
