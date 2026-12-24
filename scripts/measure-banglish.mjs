// Measures bangla-kit/banglish on the Dakshina dataset (CC BY-SA 4.0), which is not in this repository.
// Download https://github.com/google-research-datasets/dakshina, build the library, then run:
//   node scripts/measure-banglish.mjs dakshina_dataset_v1.0/bn dev
// The numbers in docs/banglish.md come from "test". Tune on "dev" only, or they stop meaning anything.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { banglishToBangla } from "../packages/core/dist/banglish.js";

const [, , folder, split = "dev", size = "3000"] = process.argv;
if (!folder)
  throw new Error("Usage: node scripts/measure-banglish.mjs <dakshina bn folder> [dev|test]");
const tidy = (s) =>
  s
    .normalize("NFC")
    .replace(/[\u200C\u200D]/g, "")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");
const lines = (...path) =>
  readFileSync(join(folder, ...path), "utf8")
    .replace(/\n$/, "")
    .split("\n");

// Word by word, from sentences that have the same number of words on both sides and no numbers.
const roman = lines("romanized", `bn.romanized.rejoined.${split}.roman.txt`);
const native = lines("romanized", `bn.romanized.rejoined.${split}.native.txt`);
const inSentences = roman.flatMap((line, i) => {
  const a = line.toLowerCase().match(/[a-z']+/g) ?? [];
  const b = tidy(native[i]).match(/[\u0980-\u09E3]+/g) ?? [];
  if (a.length !== b.length || /[0-9০-৯]/.test(line + native[i])) return [];
  return a.map((w, j) => [w.replace(/'/g, ""), b[j]]).filter(([w]) => w);
});
const alone = lines("lexicons", `bn.translit.sampled.${split}.tsv`).map((l) => {
  const [b, r] = l.split("\t");
  return [r.toLowerCase().replace(/[^a-z]/g, ""), tidy(b)];
});

/** The same "random" words every time. */
let seed = 7;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
const some = (list, n) =>
  list
    .map((x) => [random(), x])
    .sort((a, b) => a[0] - b[0])
    .slice(0, n)
    .map((x) => x[1]);

for (const [name, pairs] of [
  ["Words from sentences", some(inSentences, Number(size))],
  ["Single words", some(alone, Number(size) / 2)],
]) {
  const count = { right: 0, listed: 0, sure: 0, sureRight: 0 };
  for (const [input, want] of pairs) {
    const word = banglishToBangla(input).words[0];
    if (word === undefined) continue;
    const right = tidy(word.output) === want;
    count.right += right;
    count.listed += right || word.others.some((o) => tidy(o) === want);
    count.sure += word.sure;
    count.sureRight += word.sure && right;
  }
  const share = (a, b) => `${((a / b) * 100).toFixed(1)}%`;
  console.log(
    `${name} (${pairs.length}): right ${share(count.right, pairs.length)}, ` +
      `right or among the others ${share(count.listed, pairs.length)}, ` +
      `sure on ${share(count.sure, pairs.length)} and right on ${share(count.sureRight, count.sure)} of those`,
  );
}
