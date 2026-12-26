// The last step: packs the spelling habits, the English words, the word list and the word order into one file.
//   node packages/banglish/scripts/pack-model.mjs /tmp/banglish large_bn.msgpack.gz packages/banglish/model.bin.gz
// Build the core package first. The layout of the file is read back in src/model.ts.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { wordfreq } from "./sources.mjs";

const [, , work, frequencies, out, ...rest] = process.argv;
if (!out) throw new Error("Usage: node pack-model.mjs <work folder> <large_bn.msgpack.gz> <out>");
const textFolder = join(work, "text");
const setting = (name, usual) => {
  const at = rest.indexOf(`--${name}`);
  return at < 0 ? usual : Number(rest[at + 1]);
};
const MIN_WORD = setting("word", 6); // fewer times than this, and a word is mostly a typing mistake
const MIN_PAIR = setting("pair", 4);
const MIN_TRIPLE = setting("triple", 5);
const GAIN_PAIR = setting("gain2", 8); // how much a pair must tell us before it is kept
const GAIN_TRIPLE = setting("gain3", 14);
/** Wikipedia is far bigger than the rest, but nobody talks like that. A sentence from elsewhere counts more. */
const EVERYDAY = setting("everyday", 12);
const STEPS = 12; // costs are kept in steps of 1/12
const DISCOUNT = 0.75;
// How common a word is comes from three places: the text, wordfreq, which has subtitles and social media
// in it, and the list of the core package, which has spoken forms.
const FREQUENCIES = setting("freq", 0.4);
const CORE = setting("core", 0.2);
const RAREST = setting("rarest", 3e-8);

const step = (cost) => Math.max(0, Math.min(255, Math.round(cost * STEPS)));

// ---- the text: one sentence a line, already without what is in the practice and test parts.
const files = readdirSync(textFolder)
  .filter((f) => f.endsWith(".gz"))
  .sort();
const count = new Map(); // weighted
const seen = new Map(); // not weighted
let running = 0; // words
let sentenceCount = 0;
let weight = 0; // words, with everyday ones counted more often
let sentenceWeight = 0;
const times = () => (everyday ? EVERYDAY : 1);
let everyday = 0; // whether the line that is read now is not from Wikipedia
/** Reads the text line by line. Whole files are too long for one string. */
function* lines() {
  for (const f of files) {
    everyday = f.startsWith("wiki") ? 0 : 1;
    const bytes = gunzipSync(readFileSync(join(textFolder, f)));
    for (let from = 0, to; from < bytes.length; from = to + 1) {
      to = bytes.indexOf(10, from + 4_000_000);
      if (to < 0) to = bytes.length;
      yield* bytes.toString("utf8", from, to).split("\n");
    }
  }
}
for (const line of lines()) {
  if (line === "") continue;
  sentenceCount++;
  sentenceWeight += times();
  for (const w of line.split(" ")) {
    count.set(w, (count.get(w) ?? 0) + times());
    seen.set(w, (seen.get(w) ?? 0) + 1);
    weight += times();
    running++;
  }
}
console.log(`${sentenceCount} sentences, ${running} words`);

// ---- the word list
const { listedWords } = await import(new URL("../../core/dist/banglish.js", import.meta.url));
const core = listedWords();
let coreAll = 0;
for (const rank of core.values()) coreAll += Math.exp(-rank);
const GOOD = /^[\u0985-\u09B9\u09DC-\u09DF\u09CE][\u0981-\u09E3]*$/;
const share = new Map();
const add = (w, x) => {
  if (w.length <= 30 && GOOD.test(w) && !/\u09CD(?:\u09CD|$)/.test(w))
    share.set(w, (share.get(w) ?? 0) + x);
};
const elsewhere = wordfreq(frequencies);
for (const [w, c] of count)
  if (seen.get(w) >= MIN_WORD || core.has(w) || (elsewhere.get(w) ?? 0) >= RAREST)
    add(w, ((1 - FREQUENCIES - CORE) * c) / weight);
for (const [w, x] of elsewhere) if (x >= RAREST || share.has(w)) add(w, FREQUENCIES * x);
for (const [w, rank] of core) add(w, (CORE * Math.exp(-rank)) / coreAll);
const words = [...share.keys()].sort();
const V = words.length;
const FROM = V; // the start of a sentence
const TO = V + 1; // the end
const id = new Map(words.map((w, i) => [w, i]));
const single = new Float64Array(V + 2);
words.forEach((w, i) => (single[i] = share.get(w)));
single[TO] = sentenceWeight / weight;
console.log(`${V} words`);

// ---- pairs and triples of words, as numbers with 18 bits for each word and one for everyday text
const BITS = 18;
const LOW = BITS + 1;
if (V + 2 >= 1 << BITS) throw new Error("Too many words for 18 bits");
const room = running + sentenceCount;
const pairKeys = new Float64Array(room);
const tripleKeys = new BigUint64Array(room);
const halves = new Uint32Array(tripleKeys.buffer);
let pairEnd = 0;
let tripleEnd = 0;
const total = new Float64Array(V + 2);
for (const line of lines()) {
  if (line === "") continue;
  const s = line.split(" ");
  let a = -1;
  let b = FROM;
  total[FROM] += times();
  for (let i = 0; i <= s.length; i++) {
    const c = i === s.length ? TO : (id.get(s[i]) ?? -1);
    if (c >= 0) {
      if (c < V) total[c] += times();
      if (b >= 0) {
        pairKeys[pairEnd++] = (b * (V + 2) + c) * 2 + everyday;
        if (a >= 0) {
          halves[tripleEnd * 2] = ((b << LOW) | (c << 1) | everyday) >>> 0;
          halves[tripleEnd * 2 + 1] = (a << (BITS + LOW - 32)) | (b >>> (32 - LOW));
          tripleEnd++;
        }
      }
    }
    a = b;
    b = c;
  }
}
const pairList = pairKeys.subarray(0, pairEnd).sort();
const pairKey = [];
const pairTimes = [];
const pairSeen = [];
for (let i = 0, j; i < pairEnd; i = j) {
  const key = Math.floor(pairList[i] / 2);
  let all = 0;
  for (j = i; j < pairEnd && Math.floor(pairList[j] / 2) === key; j++)
    all += pairList[j] % 2 ? EVERYDAY : 1;
  pairKey.push(key);
  pairTimes.push(all);
  pairSeen.push(j - i);
}
const pairFrom = new Uint32Array(V + 3);
for (const k of pairKey) pairFrom[Math.floor(k / (V + 2)) + 1]++;
for (let i = 0; i < V + 2; i++) pairFrom[i + 1] += pairFrom[i];
const pairs = {
  get(key) {
    let from = 0;
    let to = pairKey.length;
    while (from < to) {
      const mid = (from + to) >> 1;
      if (pairKey[mid] < key) from = mid + 1;
      else to = mid;
    }
    return pairKey[from] === key ? pairTimes[from] : undefined;
  },
};
tripleKeys.subarray(0, tripleEnd).sort();
console.log(`${pairKey.length} pairs, ${tripleEnd} triples in the text`);

const kinds = new Float64Array(V + 2);
for (let a = 0; a < V + 2; a++) kinds[a] = pairFrom[a + 1] - pairFrom[a];
const pairShare = (a, b) => {
  if (total[a] === 0) return single[b];
  const c = pairs.get(a * (V + 2) + b) ?? 0;
  return Math.max(c - DISCOUNT, 0) / total[a] + ((DISCOUNT * kinds[a]) / total[a]) * single[b];
};

/** Keeps the followers that say more than the shorter model does, and what is left for all others. */
function keep(list, all, distinct, below, least, gain) {
  const spare = (DISCOUNT * distinct) / all;
  const chosen = [];
  let used = 0;
  let usedBelow = 0;
  for (const [w, c, seen] of list) {
    const low = below(w);
    const p = Math.max(c - DISCOUNT, 0) / all + spare * low;
    if (seen < least || seen * Math.log(p / low) < gain) continue;
    chosen.push([w, p]);
    used += p;
    usedBelow += low;
  }
  return { chosen, left: Math.max(1e-6, 1 - used) / Math.max(1e-6, 1 - usedBelow) };
}

const bytes = [];
const section = (list) => bytes.push(Uint8Array.from(list));
const number = (list, n) => {
  while (n > 127) {
    list.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  list.push(n);
};

// Triples, by their first two words.
const after = new Map();
{
  const low = (i) => halves[i * 2];
  const high = (i) => halves[i * 2 + 1];
  const last = (1 << BITS) - 1;
  for (let i = 0, j; i < tripleEnd; i = j) {
    const list = [];
    let all = 0;
    for (j = i; j < tripleEnd && high(j) === high(i) && low(j) >>> LOW === low(i) >>> LOW;) {
      const from = j;
      let sum = 0;
      for (; j < tripleEnd && high(j) === high(from) && low(j) >>> 1 === low(from) >>> 1; j++)
        sum += low(j) & 1 ? EVERYDAY : 1;
      list.push([(low(from) >>> 1) & last, sum, j - from]);
      all += sum;
    }
    if (j - i < MIN_TRIPLE) continue;
    const a = high(i) >>> (BITS + LOW - 32);
    const b = ((high(i) << (32 - LOW)) & last) | (low(i) >>> LOW);
    const r = keep(list, all, list.length, (w) => pairShare(b, w), MIN_TRIPLE, GAIN_TRIPLE);
    if (r.chosen.length > 0) after.set(a * (V + 2) + b, r);
  }
}

const pairCount = [];
const pairNext = [];
const pairCost = [];
const pairLeft = [];
const tripleCount = [];
const tripleNext = [];
const tripleCost = [];
const tripleLeft = [];
let keptPairs = 0;
let keptTriples = 0;
const followers = (a) => {
  const list = [];
  for (let i = pairFrom[a]; i < pairFrom[a + 1]; i++)
    list.push([pairKey[i] % (V + 2), pairTimes[i], pairSeen[i]]);
  return list;
};
for (let a = 0; a < V + 2; a++) {
  const next = followers(a);
  const r =
    total[a] > 0
      ? keep(next, total[a], kinds[a], (w) => single[w], MIN_PAIR, GAIN_PAIR)
      : { chosen: [], left: 1 };
  // A pair that starts a kept triple is needed as well.
  const have = new Set(r.chosen.map(([w]) => w));
  for (const [w] of next)
    if (!have.has(w) && after.has(a * (V + 2) + w)) r.chosen.push([w, pairShare(a, w)]);
  r.chosen.sort((x, y) => x[0] - y[0]);
  number(pairCount, r.chosen.length);
  pairLeft.push(128 + Math.max(-128, Math.min(127, Math.round(-Math.log(r.left) * STEPS))));
  let last = 0;
  for (const [w, p] of r.chosen) {
    keptPairs++;
    number(pairNext, w - last);
    last = w;
    pairCost.push(step(-Math.log(p)));
    const t = after.get(a * (V + 2) + w);
    number(tripleCount, t?.chosen.length ?? 0);
    if (t === undefined) continue;
    tripleLeft.push(128 + Math.max(-128, Math.min(127, Math.round(-Math.log(t.left) * STEPS))));
    let before = 0;
    for (const [z, q] of t.chosen) {
      keptTriples++;
      number(tripleNext, z - before);
      before = z;
      tripleCost.push(step(-Math.log(q)));
    }
  }
}
console.log(`${keptPairs} pairs and ${keptTriples} triples kept`);

// ---- spelling habits
const PULL = [1, 4, 6];
const LEAST = [0, 3, 5]; // a context seen fewer times than this leans on the shorter one
const levels = JSON.parse(readFileSync(join(work, "spelling.json"), "utf8"));
const floor = (s) => 1e-4 * 0.12 ** s.length;
const known = [new Map(), new Map(), new Map()];
const spelling = levels.map((level, n) => {
  const kept = [];
  for (const [p, b, q, all, list] of level) {
    if (all < LEAST[n]) continue;
    const counts = new Map(list);
    const costs = new Map();
    const below = (s) =>
      n === 0
        ? floor(s)
        : (known[n - 1].get(n === 1 ? `0|${b}|0` : `0|${b}|${q}`)?.(s) ?? floor(s));
    const p_ = (s) => ((counts.get(s) ?? 0) + PULL[n] * below(s)) / (all + PULL[n]);
    known[n].set(`${p}|${b}|${q}`, p_);
    for (const [s, c] of list)
      if (c >= 0.5 || n === 0) if (p_(s) > 2e-4) costs.set(s, step(-Math.log(p_(s))));
    const context =
      n === 0
        ? b
        : n === 1
          ? `${b}${q === 2 ? "." : q}`
          : `${p === 1 ? "." : p}${b}${q === 2 ? "." : q}`;
    kept.push(
      `${context} ${step(Math.log((all + PULL[n]) / PULL[n]))}${[...costs].map(([s, c]) => ` ${s}${c}`).join("")}`,
    );
  }
  return kept.sort().join("\n");
});

// English words: the word, how rare it is in English, and its places in the Bangla list with what the spelling costs.
const english = readFileSync(join(work, "english.tsv"), "utf8")
  .split("\n")
  .flatMap((line) => {
    const [word, rarity, ...ways] = line.split("\t");
    const all = ways.flatMap((way) => {
      const [text, cost] = way.split(":");
      return id.has(text) ? [`${id.get(text)}:${step(Math.max(0, Number(cost)))}`] : [];
    });
    return all.length > 0
      ? [`${word} ${step(Math.max(3, Number(rarity)) * Math.LN10)} ${all.join(" ")}`]
      : [];
  })
  .join("\n");

let front = "";
let previous = "";
for (const w of words) {
  let same = 0;
  while (same < 9 && same < previous.length && previous[same] === w[same]) same++;
  front += same + w.slice(same);
  previous = w;
}
const text = new TextEncoder();
bytes.push(text.encode(spelling.join("\n\n")), text.encode(english), text.encode(front));
section([...single].map((p) => (p > 0 ? step(-Math.log(p)) : 255)));
for (const l of [
  pairCount,
  pairNext,
  pairCost,
  pairLeft,
  tripleCount,
  tripleNext,
  tripleCost,
  tripleLeft,
])
  section(l);

const head = new Uint32Array([0x4b4e4c42, 2, V, ...bytes.map((b) => b.length)]);
const whole = Buffer.concat([Buffer.from(head.buffer), ...bytes]);
const small = gzipSync(whole, { level: 9 });
writeFileSync(out, small);
const names =
  "spelling english words single pairCount pairNext pairCost pairLeft tripleCount tripleNext tripleCost tripleLeft".split(
    " ",
  );
console.log(
  names.map((n, i) => `${n} ${Math.round(gzipSync(bytes[i]).length / 1024)}`).join(", "),
  "KB",
);
console.log(`${out}: ${(small.length / 1e6).toFixed(2)} MB`);
