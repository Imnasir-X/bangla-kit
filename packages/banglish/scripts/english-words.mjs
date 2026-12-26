// How English words are written in Bangla letters: driver ড্রাইভার, cute কিউট.
//   node packages/banglish/scripts/english-words.mjs cmudict.dict large_en.msgpack.gz large_bn.msgpack.gz /tmp/banglish
// Every sound of the English word can be written in a few ways. All of them are tried, and the way that
// is really used, going by a list of Bangla words, wins.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { sounds, tidy, wordfreq } from "./sources.mjs";

const [, , dictionary, english, bangla, out] = process.argv;
if (!out)
  throw new Error(
    "Usage: node english-words.mjs <cmudict.dict> <large_en> <large_bn> <work folder>",
  );
const RAREST = 10 ** -5.6;
const MOST = 14; // what the sounds may cost altogether

/** "written:cost". A vowel has two forms: after a consonant, and at the start or after a vowel. */
const read = (s) =>
  s.split(" ").map((x) => {
    const [t, c] = tidy(x).split(":");
    return [t, Number(c)];
  });
const CONSONANTS = Object.fromEntries(
  Object.entries({
    B: "ব:0",
    CH: "চ:0",
    D: "ড:0 দ:1.5",
    DH: "দ:0 ড:2",
    F: "ফ:0",
    G: "গ:0",
    HH: "হ:0",
    JH: "জ:0",
    K: "ক:0",
    L: "ল:0",
    M: "ম:0",
    N: "ন:0 ণ:3",
    NG: "ং:0 ঙ:.5 ঙ্গ:.6 ন:1.5",
    P: "প:0",
    R: "র:0",
    S: "স:0 শ:2 ছ:3",
    SH: "শ:0 স:1.5 ষ:2.5",
    T: "ট:0 ত:1.5 ৎ:4",
    TH: "থ:0 ট:2 দ:3",
    V: "ভ:0 ব:1.5",
    Z: "জ:0 য:1.5 স:2.5",
    ZH: "জ:0 শ:1.5",
  }).map(([k, v]) => [k, read(v)]),
);
const VOWELS = Object.fromEntries(
  Object.entries({
    AA: ["া:.4 :.3 ো:1.5", "অ:0 আ:.3"],
    AE: ["্যা:0 া:1.3 ে:1.2", "অ্যা:0 এ:.6 আ:1.2 এ্যা:.6"],
    AH: ["া:.2 :1 ে:1.2 ি:1.3 ো:1.3 ু:3", "আ:.2 অ:.8 এ:1.4 ই:2"],
    AO: [":.2 ো:.6 া:1.5", "অ:0 ও:.6 আ:1.8"],
    AW: ["াউ:0 াও:1", "আউ:0"],
    AY: ["াই:0 ায়:1.5 ি:2.5", "আই:0"],
    EH: ["ে:0 ি:2.5 ্যা:2", "এ:0 ই:2"],
    ER: ["ার:0 র:.8 ের:2 ুর:3 ো:4 ারি:4", "আর:0 অর:1"],
    EY: ["ে:0 েই:.7 া:2.5 ্যা:1.8", "এ:0 এই:.6"],
    IH: ["ি:0 ে:1.4 ী:2.5 া:3 :3", "ই:0 এ:1.5"],
    IY: ["ি:0 ী:.8 ে:3", "ই:0 ঈ:2 য়ি:3"],
    OW: ["ো:0 :1 োউ:2", "ও:0 অ:1.5"],
    OY: ["য়ে:.2 য়:.5 োয়:.6 োই:1", "অয়:.5 ওয়:.5"],
    UH: ["ু:0 ো:2.5", "উ:0"],
    UW: ["ু:0 িউ:1 ূ:2 ুয়:3", "উ:0 ইউ:.8"],
  }).map(([k, v]) => [k, v.map(read)]),
);

/** Sounds that are written together. Each one is tried next to the plain way. */
const TOGETHER = Object.entries({
  "N JH": "ঞ্জ:-.3",
  "N CH": "ঞ্চ:-.3",
  "G Z": "ক্স:.1 গজ:.6",
  "K S": "ক্স:-.1 কস:.3",
  "G JH": "জ:0",
  "K W": "কুই:.5 কোয়:.2 কুয়:.6",
  "SH AH N": "শন:-.5 সন:.6",
  "CH AH N": "শন:0 চন:.4",
  "ZH AH N": "শন:0 জন:.4",
  "Y AH": "ু:.2 িউ:.4",
  "Y UW": "িউ:-.1 ইউ:0 ু:1.2",
  "Y ER": "ুর:.3 িয়র:.4",
  "Y UH": "িউ:0 ু:.5",
  "IH R": "িয়ার:0 িয়র:.4 ির:.4 ের:.8 ইর:.6",
  "EH R": "েয়ার:0 ের:.2 এয়ার:0",
  "IY ER": "িয়ার:0 িয়র:.3",
  "AY ER": "ায়ার:0 াইয়ার:.4 আয়ার:.1",
  "AW ER": "াওয়ার:0 আওয়ার:0",
  "AY AH": "ায়া:0 াইয়া:.4",
  "IY AH": "িয়া:0 িয়ে:.2 িয়:.4",
  "IY OW": "িও:0",
  "Z M": "জম:0",
  "AO R": "োর:0 র:.3 অর:.2 ওর:.2",
  "AA R": "ার:0 আর:0",
  "UH R": "ুর:.3 ুয়র:.2 োর:.6",
}).map(([k, v]) => [k.split(" "), read(v)]);

const used = wordfreq(bangla);
const starts = new Set();
for (const w of used.keys()) for (let i = 1; i <= w.length; i++) starts.add(w.slice(0, i));

/** All the ways to write these sounds that are Bangla words, with what each costs. */
function ways(list) {
  const plain = list.map((x) => x.replace(/\d/, ""));
  // By how many sounds are written. "open" says what the last thing was: 1 a consonant without a vowel,
  // 2 a vowel that another one can follow, 0 the start or anything else.
  const states = Array.from({ length: plain.length + 1 }, () => new Map());
  states[0].set("|0", 0);
  const put = (at, text, open, cost) => {
    if (cost > MOST || !starts.has(text)) return;
    const key = `${text}|${open}`;
    if (cost < (states[at].get(key) ?? Infinity)) states[at].set(key, cost);
  };
  const CONSONANT = /^[\u0995-\u09B9\u09CE\u09DC-\u09DF]/;
  const SIGN = /^[\u09BE-\u09CC\u09CD]/;
  for (let at = 0; at < plain.length; at++) {
    const s = plain[at];
    for (const [key, cost] of states[at]) {
      const [text, open] = key.split("|");
      const write = (to, t, more) => {
        const ends = CONSONANT.test(t.at(-1)) ? 1 : 2;
        if (t === "") put(to, text, 2, cost + more);
        else if (SIGN.test(t)) {
          if (open === "1") put(to, text + t, ends, cost + more);
        } else if (CONSONANT.test(t)) {
          // Two consonants without a vowel in between are mostly joined: ক্রিম, not করিম.
          if (open === "1") put(to, `${text}্${t}`, ends, cost + more);
          put(to, text + t, ends, cost + more + (open === "1" && CONSONANTS[s] ? 0.4 : 0));
        } else if (open !== "1") put(to, text + t, ends, cost + more);
      };
      if (s === "W") {
        write(at + 1, tidy("ওয়"), 0);
        if (open !== "1") put(at + 1, `${text}উ`, 2, cost + 0.2);
        else {
          put(at + 1, text + tidy("ওয়"), 1, cost + 0.3);
          put(at + 1, `${text}ু`, 2, cost + 0.4);
          put(at + 1, `${text}${tidy("োয়")}`, 1, cost + 0.6);
        }
      } else if (s === "Y") {
        write(at + 1, "ই", 0.1);
        write(at + 1, "ি", 0.1);
        write(at + 1, tidy("ইয়"), 0.2);
      } else {
        for (const [t, c] of CONSONANTS[s] ?? VOWELS[s].flat()) write(at + 1, t, c);
        if (list[at] === "IH0") write(at + 1, "ে", 0.3); // budget, market
      }
      if (CONSONANTS[s] && at > 0) put(at + 1, text, open, cost + 2.5); // not written
      for (const [group, ways] of TOGETHER)
        if (group.every((x, i) => plain[at + i] === x))
          for (const [t, c] of ways) write(at + group.length, t, c);
    }
  }
  const found = new Map();
  for (const [key, cost] of states[plain.length]) {
    const [text] = key.split("|");
    if (used.has(text) && cost < (found.get(text) ?? Infinity)) found.set(text, cost);
  }
  return found;
}

const lines = [];
const missing = [];
const common = wordfreq(english);
for (const [word, said] of sounds(dictionary)) {
  const share = common.get(word) ?? 0;
  if (share < RAREST || word.length < 2 || !/[aeiouy]/.test(word)) continue;
  const all = new Map();
  for (const way of said)
    for (const [text, cost] of ways(way))
      if (cost < (all.get(text) ?? Infinity)) all.set(text, cost);
  const ranked = [...all]
    .map(([text, cost]) => [text, cost - 0.35 * Math.log(used.get(text) / 1e-8), cost])
    .filter(([, , cost]) => cost <= 0.9 + 0.42 * said[0].length)
    .sort((a, b) => a[1] - b[1]);
  if (ranked.length === 0) missing.push([word, share]);
  else {
    const near = ranked.filter((r) => r[1] <= ranked[0][1] + 1).slice(0, 3);
    lines.push(
      [
        word,
        (-Math.log10(share)).toFixed(2),
        ...near.map((r) => `${r[0]}:${(ranked[0][2] + r[1] - ranked[0][1]).toFixed(1)}`),
      ].join("\t"),
    );
  }
}
writeFileSync(join(out, "english.tsv"), lines.join("\n"));
missing.sort((a, b) => b[1] - a[1]);
console.log(`${lines.length} English words found in Bangla, ${missing.length} not.`);
console.log(
  "Common ones not found:",
  missing
    .slice(0, 60)
    .map((m) => m[0])
    .join(" "),
);
