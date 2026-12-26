// Step 1 of 2: learns how people write each Bangla letter in English letters.
//   node packages/banglish/scripts/train-spelling.mjs dakshina_dataset_v1.0/bn /tmp/banglish
// Takes about half a minute. Only the training part of the word lists is read.
//
// Every Bangla letter gives zero to five English letters, and which ones depends on the letter before
// and the letter after. Nobody wrote down which letters belong together, so expectation maximisation
// finds out: guess, count, and guess again.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tidy } from "./tidy.mjs";

const [, , data, out] = process.argv;
if (!out) throw new Error("Usage: node train-spelling.mjs <dakshina bn folder> <work folder>");
mkdirSync(out, { recursive: true });

const LONGEST_PIECE = 5;
const START = 1;
const END = 2;
const PULL = [1, 4, 6]; // how strongly each level leans on the one below it

const pieces = new Map();
const pieceId = (s) => {
  if (!pieces.has(s)) pieces.set(s, pieces.size);
  return pieces.get(s);
};
const pairs = [];
for (const line of readFileSync(join(data, "lexicons/bn.translit.sampled.train.tsv"), "utf8").split(
  "\n",
)) {
  const [bangla, roman, times] = line.split("\t");
  if (!times) continue;
  const b = Array.from(tidy(bangla), (c) => c.charCodeAt(0));
  const r = roman.toLowerCase().replace(/[^a-z]/g, "");
  if (!r || b.length === 0) continue;
  const at = [];
  for (let j = 0; j <= r.length; j++)
    for (let l = 0; l <= LONGEST_PIECE; l++)
      at.push(j + l <= r.length ? pieceId(r.slice(j, j + l)) : -1);
  pairs.push({ b, m: r.length, at, times: Number(times) });
}
const text = [...pieces.keys()];
const floor = text.map((s) => 1e-4 * 0.12 ** s.length);
console.log(`${pairs.length} pairs, ${text.length} pieces`);

const key = (p, b, q) => (p * 4096 + (b & 4095)) * 4096 + q;
const small = (c) => (c < 3 ? c : c & 4095);
let levels = null; // [by letter, by letter and next, by both sides]
let deep = false;

const share = (level, k, piece, below) => {
  const e = levels[level].get(k);
  if (e === undefined) return below;
  return ((e.n.get(piece) ?? 0) + PULL[level] * below) / (e.total + PULL[level]);
};
function probability(p, b, q, piece) {
  if (levels === null) return [0.2, 0.5, 0.2, 0.02, 0.02, 0.02][text[piece].length];
  let x = share(0, key(0, b, 0), piece, floor[piece]);
  if (deep) {
    x = share(1, key(0, b, q), piece, x);
    x = share(2, key(p, b, q), piece, x);
  }
  return x;
}

function pass() {
  const next = [new Map(), new Map(), new Map()];
  const add = (level, k, piece, c) => {
    let e = next[level].get(k);
    if (e === undefined) next[level].set(k, (e = { n: new Map(), total: 0 }));
    e.n.set(piece, (e.n.get(piece) ?? 0) + c);
    e.total += c;
  };
  const W = LONGEST_PIECE + 1;
  let surprise = 0;
  for (const { b, m, at, times } of pairs) {
    const n = b.length;
    const M = m + 1;
    const f = new Float64Array((n + 1) * M);
    const g = new Float64Array((n + 1) * M);
    const q = new Float64Array(n * M * W);
    f[0] = 1;
    for (let i = 0; i < n; i++) {
      const before = i ? small(b[i - 1]) : START;
      const after = i + 1 < n ? small(b[i + 1]) : END;
      for (let j = 0; j < M; j++) {
        const x = f[i * M + j];
        if (x === 0) continue;
        for (let l = 0; l < W && j + l <= m; l++) {
          const y = probability(before, small(b[i]), after, at[j * W + l]);
          q[(i * M + j) * W + l] = y;
          f[(i + 1) * M + j + l] += x * y;
        }
      }
    }
    const whole = f[n * M + m];
    if (!(whole > 1e-280)) continue;
    surprise -= Math.log(whole) * times;
    g[n * M + m] = 1;
    for (let i = n - 1; i >= 0; i--)
      for (let j = 0; j < M; j++) {
        if (f[i * M + j] === 0) continue;
        for (let l = 0; l < W && j + l <= m; l++)
          g[i * M + j] += q[(i * M + j) * W + l] * g[(i + 1) * M + j + l];
      }
    for (let i = 0; i < n; i++) {
      const before = i ? small(b[i - 1]) : START;
      const after = i + 1 < n ? small(b[i + 1]) : END;
      for (let j = 0; j < M; j++)
        for (let l = 0; l < W && j + l <= m; l++) {
          const c =
            ((f[i * M + j] * q[(i * M + j) * W + l] * g[(i + 1) * M + j + l]) / whole) * times;
          if (c < 1e-4) continue;
          const piece = at[j * W + l];
          const letter = small(b[i]);
          add(0, key(0, letter, 0), piece, c);
          add(1, key(0, letter, after), piece, c);
          add(2, key(before, letter, after), piece, c);
        }
    }
  }
  levels = next;
  return surprise;
}

for (let i = 0; i < 9; i++) {
  deep = i >= 6;
  console.log(`pass ${i + 1}: ${Math.round(pass())}`);
}
const code = (c) => (c < 3 ? c : String.fromCharCode(c));
const saved = levels.map((level) =>
  [...level].map(([k, e]) => {
    const q = k % 4096;
    const b = Math.floor(k / 4096) % 4096;
    const p = Math.floor(k / 4096 / 4096);
    return [code(p), code(b), code(q), e.total, [...e.n].map(([piece, c]) => [text[piece], c])];
  }),
);
writeFileSync(join(out, "spelling.json"), JSON.stringify(saved));
console.log(saved.map((l) => l.length).join(" / "), "contexts");
