// Packs the Bangla word list for bangla-kit/banglish.
//   git clone --depth 1 https://github.com/unicode-org/unilex
//   node scripts/build-banglish-words.mjs unilex/data/frequency/bn.txt
// Each entry is: how many letters are the same as in the word before (0 to 9), the other letters,
// and a capital letter for how common the word is (A is most common).
import { readFileSync, writeFileSync } from "node:fs";

const FEWEST = 500; // Words seen once in the source are mostly typing mistakes.
const counts = new Map();
for (const line of readFileSync(process.argv[2], "utf8").split("\n")) {
  const [word, count] = line.split("\t");
  if (!/^\d+$/.test(count ?? "")) continue;
  const key = word
    .normalize("NFC")
    .replace(/[\u200C\u200D]/g, "")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");
  if (
    /^[\u0985-\u09B9\u09DC-\u09DF\u09CE][\u0981-\u09E3]*$/.test(key) &&
    !/\u09CD(?:\u09CD|$)/.test(key)
  )
    counts.set(key, (counts.get(key) ?? 0) + Number(count));
}
const most = Math.max(...counts.values());
let before = "";
let out = "";
for (const word of [...counts.keys()].sort()) {
  const count = counts.get(word);
  if (count < FEWEST) continue;
  let same = 0;
  while (same < 9 && same < before.length && word[same] === before[same]) same++;
  const rank = Math.min(25, Math.round(Math.log(most / count) * 1.8));
  out += same + word.slice(same) + String.fromCharCode(65 + rank);
  before = word;
}
writeFileSync(
  new URL("../packages/core/src/banglish-words.ts", import.meta.url),
  `// Made by scripts/build-banglish-words.mjs from UNILEX (https://github.com/unicode-org/unilex).
// Copyright 2017-2024 Unicode, Inc. Used under the Unicode License V3, see THIRD_PARTY.md.
export const WORDS =
  ${JSON.stringify(out)};
`,
);
