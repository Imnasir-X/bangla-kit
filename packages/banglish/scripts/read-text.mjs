// Makes clean Bangla sentences, one a line, out of the text that the model learns word order from.
//   node packages/banglish/scripts/read-text.mjs dakshina_dataset_v1.0/bn /tmp/banglish/text <files...>
// Files: TensorFlow Datasets records of Wikipedia (wikipedia-train.tfrecord-...), text with a sentence a
// line (.txt) and MASSIVE requests (.jsonl). Give each file its own process to use all of the computer.
//
// Nothing of the practice and test sentences may be learned: a Wikipedia article that shares seven words
// in a row with them is left out whole, and any sentence that shares five.
import { closeSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gzipSync } from "node:zlib";
import { tidy } from "./sources.mjs";

const [, , data, out, ...files] = process.argv;
if (files.length === 0)
  throw new Error("Usage: node read-text.mjs <dakshina bn folder> <out> <files...>");
mkdirSync(out, { recursive: true });

const wordsOf = (s) => s.match(/[\u0980-\u09E3]+/g) ?? [];
const runs = (w, n) =>
  Array.from({ length: Math.max(0, w.length - n + 1) }, (_, i) => w.slice(i, i + n).join(" "));
const whole = new Set();
const five = new Set();
const seven = new Set();
for (const part of ["dev", "test"])
  for (const line of readFileSync(
    join(data, `romanized/bn.romanized.rejoined.${part}.native.txt`),
    "utf8",
  ).split("\n")) {
    for (const s of tidy(line).split(/[।?!]/)) whole.add(wordsOf(s).join(" "));
    for (const x of runs(wordsOf(tidy(line)), 5)) five.add(x);
    for (const x of runs(wordsOf(tidy(line)), 7)) seven.add(x);
  }

/** The fields of a protocol buffer message that have a length. */
function* fields(b) {
  let at = 0;
  const number = () => {
    let x = 0;
    let shift = 0;
    for (;;) {
      const c = b[at++];
      x += (c & 127) * 2 ** shift;
      shift += 7;
      if (c < 128) return x;
    }
  };
  while (at < b.length) {
    const tag = number();
    if (tag % 8 !== 2) throw new Error("This is not a record with text");
    const size = number();
    yield [tag >> 3, b.subarray(at, (at += size))];
  }
}
/** The text of every article in a file of TensorFlow records. */
function* articles(file) {
  const f = openSync(file, "r");
  const head = Buffer.alloc(12);
  while (readSync(f, head, 0, 12, null) === 12) {
    const record = Buffer.alloc(Number(head.readBigUInt64LE(0)) + 4);
    readSync(f, record, 0, record.length, null);
    for (const [, features] of fields(record.subarray(0, -4)))
      for (const [, entry] of fields(features)) {
        const { 1: name, 2: value } = Object.fromEntries(fields(entry));
        if (name.toString() !== "text") continue;
        for (const [, list] of fields(value))
          for (const [, text] of fields(list)) yield text.toString("utf8");
      }
  }
  closeSync(f);
}

for (const file of files) {
  const kept = [];
  let left = 0;
  const add = (text) => {
    for (const s of text.split(/[।?!\n]/)) {
      const w = wordsOf(s);
      if (w.length < 2 || (s.match(/[A-Za-z]/g)?.length ?? 0) > s.length / 3) continue;
      if (whole.has(w.join(" ")) || runs(w, 5).some((x) => five.has(x))) left++;
      else kept.push(w.join(" "));
    }
  };
  if (file.includes("tfrecord")) {
    for (const raw of articles(file)) {
      const text = tidy(raw);
      if (!runs(wordsOf(text), 7).some((x) => seven.has(x))) add(text);
    }
  } else if (file.endsWith(".jsonl"))
    for (const line of readFileSync(file, "utf8").split("\n"))
      if (line) add(tidy(JSON.parse(line).utt));
      else for (const line of readFileSync(file, "utf8").split("\n")) add(tidy(line));
  const parts = [];
  for (let i = 0; i < kept.length; i += 100_000)
    parts.push(gzipSync(kept.slice(i, i + 100_000).join("\n") + "\n", { level: 1 }));
  writeFileSync(join(out, `${basename(file)}.gz`), Buffer.concat(parts));
  console.log(`${basename(file)}: ${kept.length} sentences, ${left} left out`);
}
