// Step 2 of 2: packs the spelling habits, the word list and the sentence model into one file.
//   node packages/banglish/scripts/pack-model.mjs dakshina_dataset_v1.0/bn /tmp/banglish packages/banglish/model.bin.gz
// Build the core package first. The layout of the file is read back in src/model.ts.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { tidy } from "./tidy.mjs";

const [, , data, work, out, ...rest] = process.argv;
if (!out) throw new Error("Usage: node pack-model.mjs <dakshina bn folder> <work folder> <out>");
const setting = (name, usual) => {
  const at = rest.indexOf(`--${name}`);
  return at < 0 ? usual : Number(rest[at + 1]);
};
const MIN_WORD = setting("word", 3); // fewer times than this, and a word is mostly a typing mistake
const MIN_PAIR = setting("pair", 2);
const MIN_TRIPLE = setting("triple", 3);
const GAIN_PAIR = setting("gain2", 3); // how much a pair must tell us before it is kept
const GAIN_TRIPLE = setting("gain3", 6);
const STEPS = 12; // costs are kept in steps of 1/12
const DISCOUNT = 0.75;
const NEWS = 0.35; // share of the core list, which comes from news and chat, in how common a word is

const step = (cost) => Math.max(0, Math.min(255, Math.round(cost * STEPS)));

// ---- the text. Sentences that are in the practice or test part are left out.
const kept = new Set();
for (const part of ["dev", "test"])
  for (const l of readFileSync(
    join(data, `romanized/bn.romanized.rejoined.${part}.native.txt`),
    "utf8",
  ).split("\n"))
    for (const s of tidy(l).split(/[।?!]/))
      kept.add((s.match(/[\u0980-\u09E3]+/g) ?? []).join(" "));
const file = join(data, "native_script_wikipedia/bn.wiki-filt.train.text.shuf.txt.gz");
const sentences = [];
const count = new Map();
let dropped = 0;
for (const line of gunzipSync(readFileSync(file)).toString("utf8").split("\n"))
  for (const s of tidy(line).split(/[।?!]/)) {
    const w = s.match(/[\u0980-\u09E3]+/g);
    if (w === null) continue;
    if (w.length > 1 && kept.has(w.join(" "))) {
      dropped++;
      continue;
    }
    sentences.push(w);
    for (const x of w) count.set(x, (count.get(x) ?? 0) + 1);
  }
let running = 0;
for (const c of count.values()) running += c;
console.log(`${sentences.length} sentences, ${running} words, ${dropped} sentences left out`);

// ---- the word list
const { listedWords } = await import(new URL("../../core/dist/banglish.js", import.meta.url));
const core = listedWords();
let coreAll = 0;
for (const rank of core.values()) coreAll += Math.exp(-rank);
const GOOD = /^[\u0985-\u09B9\u09DC-\u09DF\u09CE][\u0981-\u09E3]*$/;
const share = new Map();
for (const [w, c] of count)
  if (
    (c >= MIN_WORD || core.has(w)) &&
    w.length <= 30 &&
    GOOD.test(w) &&
    !/\u09CD(?:\u09CD|$)/.test(w)
  )
    share.set(w, ((1 - NEWS) * c) / running);
for (const [w, rank] of core)
  share.set(w, (share.get(w) ?? 0) + (NEWS * Math.exp(-rank)) / coreAll);
const words = [...share.keys()].sort();
const V = words.length;
const FROM = V; // the start of a sentence
const TO = V + 1; // the end
const id = new Map(words.map((w, i) => [w, i]));
const single = new Float64Array(V + 2);
words.forEach((w, i) => (single[i] = share.get(w)));
single[TO] = sentences.length / running;
console.log(`${V} words`);

// ---- pairs and triples of words
const SIZE = BigInt(V + 2);
const pairKeys = [];
const tripleKeys = [];
const total = new Float64Array(V + 2);
for (const s of sentences) {
  let a = -1;
  let b = FROM;
  total[FROM]++;
  for (let i = 0; i <= s.length; i++) {
    const c = i === s.length ? TO : (id.get(s[i]) ?? -1);
    if (c >= 0) {
      if (c < V) total[c]++;
      if (b >= 0) {
        pairKeys.push(b * (V + 2) + c);
        if (a >= 0) tripleKeys.push(BigInt(a) * SIZE * SIZE + BigInt(b) * SIZE + BigInt(c));
      }
    }
    a = b;
    b = c;
  }
}
const runs = function* (sorted) {
  for (let i = 0, j; i < sorted.length; i = j) {
    for (j = i + 1; j < sorted.length && sorted[j] === sorted[i];) j++;
    yield [sorted[i], j - i];
  }
};
const pairs = new Map(runs(Float64Array.from(pairKeys).sort()));
pairKeys.length = 0;
const triples = BigUint64Array.from(tripleKeys).sort();
tripleKeys.length = 0;
console.log(`${pairs.size} pairs, ${triples.length} triples in the text`);

const kinds = new Float64Array(V + 2);
for (const k of pairs.keys()) kinds[Math.floor(k / (V + 2))]++;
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
  for (const [w, c] of list) {
    const low = below(w);
    const p = Math.max(c - DISCOUNT, 0) / all + spare * low;
    if (c < least || c * Math.log(p / low) < gain) continue;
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
  let now = -1n;
  let list = [];
  const close = () => {
    if (now < 0n) return;
    let all = 0;
    for (const [, c] of list) all += c;
    const a = Number(now / SIZE);
    const b = Number(now % SIZE);
    if (all < MIN_TRIPLE) return;
    const r = keep(list, all, list.length, (w) => pairShare(b, w), MIN_TRIPLE, GAIN_TRIPLE);
    if (r.chosen.length > 0) after.set(a * (V + 2) + b, r);
  };
  for (const [k, c] of runs(triples)) {
    const head = k / SIZE;
    if (head !== now) {
      close();
      now = head;
      list = [];
    }
    list.push([Number(k % SIZE), c]);
  }
  close();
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
const followers = Array.from({ length: V + 2 }, () => []);
for (const [k, c] of pairs) followers[Math.floor(k / (V + 2))].push([k % (V + 2), c]);
for (let a = 0; a < V + 2; a++) {
  const r =
    total[a] > 0
      ? keep(followers[a], total[a], kinds[a], (w) => single[w], MIN_PAIR, GAIN_PAIR)
      : { chosen: [], left: 1 };
  // A pair that starts a kept triple is needed as well.
  const have = new Set(r.chosen.map(([w]) => w));
  for (const [w] of followers[a])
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

let front = "";
let previous = "";
for (const w of words) {
  let same = 0;
  while (same < 9 && same < previous.length && previous[same] === w[same]) same++;
  front += same + w.slice(same);
  previous = w;
}
const text = new TextEncoder();
bytes.push(text.encode(spelling.join("\n\n")), text.encode(front));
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

const head = new Uint32Array([0x4b4e4c42, 1, V, ...bytes.map((b) => b.length)]);
const whole = Buffer.concat([Buffer.from(head.buffer), ...bytes]);
const small = gzipSync(whole, { level: 9 });
writeFileSync(out, small);
const names =
  "spelling words single pairCount pairNext pairCost pairLeft tripleCount tripleNext tripleCost tripleLeft".split(
    " ",
  );
console.log(
  names.map((n, i) => `${n} ${Math.round(gzipSync(bytes[i]).length / 1024)}`).join(", "),
  "KB",
);
console.log(`${out}: ${(small.length / 1e6).toFixed(2)} MB`);
