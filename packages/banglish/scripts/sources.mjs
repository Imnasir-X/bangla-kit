// Reads the files that the model is made from.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

/** One way to write every letter: ড়, ঢ় and য় as one code point, and no joiners. */
export const tidy = (s) =>
  s
    .normalize("NFC")
    .replace(/[\u200C\u200D]/g, "")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");

/** The part of MessagePack that wordfreq uses: maps, lists, text and small numbers. */
function unpack(b) {
  let at = 0;
  const long = (n) => {
    const x = b.readUIntBE(at, n);
    at += n;
    return x;
  };
  const text = (n) => b.toString("utf8", at, (at += n));
  const list = (n) => Array.from({ length: n }, value);
  const map = (n) => Object.fromEntries(Array.from({ length: n }, () => [value(), value()]));
  function value() {
    const t = b[at++];
    if (t < 0x80) return t;
    if (t < 0x90) return map(t & 15);
    if (t < 0xa0) return list(t & 15);
    if (t < 0xc0) return text(t & 31);
    if (t === 0xcc) return long(1);
    if (t === 0xd9) return text(long(1));
    if (t === 0xda) return text(long(2));
    if (t === 0xdc) return list(long(2));
    if (t === 0xdd) return list(long(4));
    throw new Error(`MessagePack type ${t} is not expected here`);
  }
  return value();
}

/** Every word of a wordfreq list (wordfreq/data/large_bn.msgpack.gz) and its share of all words. */
export function wordfreq(file) {
  const [, ...steps] = unpack(gunzipSync(readFileSync(file)));
  return new Map(steps.flatMap((words, i) => words.map((w) => [tidy(w), 10 ** (-i / 100)])));
}

/** How English words sound, from cmudict.dict: word, sounds. Only the first way of saying each. */
export function sounds(file) {
  const out = new Map();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const [word, ...rest] = line.replace(/ #.*/, "").split(" ");
    if (!/^[a-z]+(?:\(\d\))?$/.test(word)) continue;
    const key = word.replace(/\(.*/, "");
    out.set(key, [...(out.get(key) ?? []), rest]);
  }
  return out;
}
