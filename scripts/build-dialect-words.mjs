// Makes packages/core/src/packs/dialect-data.ts from packages/core/data/dialect-words.tsv.
// Run: node scripts/build-dialect-words.mjs
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../packages/core/", import.meta.url);
const [, ...rows] = readFileSync(new URL("data/dialect-words.tsv", root), "utf8")
  .trimEnd()
  .split("\n")
  .map((line) => line.split("\t"));

const nfc = (s) => s.normalize("NFC");
/** Which list a row goes to. Null leaves it out. */
function group(form, standard, tag) {
  const std = nfc(standard);
  const is = (...words) => words.some((w) => std.startsWith(nfc(w)));
  switch (tag) {
    case "money":
      return is("টাকা") ? "taka" : "plain";
    case "piece":
      if (is("পিস")) return "pieces";
      return form.startsWith("-") || ["টা", "টি", "খান", "গুলো"].includes(std) ? null : "skip";
    case "hours":
      return std === nfc("ঘণ্টা") || is("ঘণ্টা") ? "hours" : "skip";
    case "advance":
    case "loan":
      return is("অগ্রিম", "অ্যাডভান্স", "হাওলাত", "ধার", "কর্জ", "ঋণ", "লোন", "দাদন", "আগাম")
        ? "advance"
        : "plain";
    case "wage":
    case "bonus":
      return "wage";
    case "deduct":
      return "deduct";
    case "overtime":
      return is("ওভারটাইম", "ওটি") ? "overtime" : "plain";
    case "gave1":
      return is("দিয়েছি", "দিলাম", "দিয়েছিলাম") ? "gave1" : "made";
    case "gave3":
      return is("দিয়েছে", "দিল", "দিয়েছিল", "দিলেন") ? "gave3" : "made";
    case "took3":
      return is("নিয়ে", "নিল", "পেয়েছে", "পেল", "পেয়েছিল") ? "took" : "made";
    case "got1":
      return is("পেয়ে", "পেলাম", "পাইলাম") ? "got" : "plain";
    case "came":
      if (is("আছ", "ছিল", "থাক", "উপস্থিত")) return "plain";
      return is("এসে", "এল", "এলো", "আসল") ? "came" : "plain";
    case "notcame":
      return is("আসেনি", "আসিনি", "আসেননি", "এল না", "এলো না", "আসে না") ? "notcame" : "plain";
    case "present":
      return is("হাজির", "উপস্থিত", "প্রেজেন্ট") ? "present" : "plain";
    case "absent":
      return is("ছুটি", "অনুপস্থিত", "অ্যাবসেন্ট", "গরহাজির", "কামাই", "এবসেন্ট")
        ? "absent"
        : "plain";
    case "negation":
      if (["না", "নেই", "নাই", "নি"].includes(std)) return "not";
      if (
        is("দেয়নি", "দিইনি", "দিলাম না", "দিল না", "নেয়নি", "নিইনি", "নিল না", "পাইনি", "পায়নি")
      )
        return "notgiven";
      return "plain";
    case "made":
      return "made";
    case "bought":
      return "bought";
    case "spent":
      return "made";
    case "asked":
    case "willgive":
      return "notyet";
    case "about":
      return is("ধর", "এমন", "কম", "বেশি") || /েক$/.test(std) ? "plain" : "about";
    case "each":
      return is("করে")
        ? "each"
        : is("প্রতি", "দর", "রেট") && !is("প্রতিদিন", "প্রতি দিন")
          ? "rate"
          : "plain";
    case "only":
      return "except";
    case "all":
      return is("সবাই", "সকলে", "সকল") ? "everyone" : "plain";
    case "total":
      return "floor";
    case "together":
      return is("সবাই মিলে", "মিলে") ? "floor" : "plain";
    case "person":
      return "person";
    case "customer":
      return "customer";
    case "cost":
    case "goods":
      return tag;
    case "and":
      return "and";
    default:
      return "plain"; // day, pronoun, place, other
  }
}

const UNITS = new Set(
  "একপিস আলি হালি গণ্ডা গন্ডা জোড়া জোরা দুনো ডজন ডজনখানেক ডজোন ডর্জন ডরজন কুড়ি কুরি দশশো আটটা"
    .split(" ")
    .map(nfc),
);
const lists = {};
const numbers = new Map();
const seen = new Map();
const skip = new Set(["ending", "number"]);
for (const [form, standard, tag, , confidence, , note] of rows) {
  if (confidence === "low" || /[a-z]/i.test(form)) continue;
  if (tag === "number") {
    const value = Number(standard);
    if (/[\s-]/.test(form) || !Number.isInteger(value) || value > 99) continue;
    // The reader cuts টা, ডা and জন off by itself, and counts a dozen or a pair as a unit.
    if (
      /(?:টা|টি|টে|ডা|ডি|ডে|ডো|গা|গু|গো|জন|খান|গুয়া|ুয়া|গান|ঞ্ঞা|ঞ্ঞো)$/.test(form) &&
      form !== nfc("আটটা")
    )
      continue;
    if (UNITS.has(form)) continue;
    const had = numbers.get(form) ?? { values: new Set(), risky: false };
    had.values.add(value);
    had.risky ||= note !== "" && !/spelling/i.test(note);
    numbers.set(form, had);
    continue;
  }
  if (skip.has(tag) || form.startsWith("-")) continue;
  const name = group(form, standard, tag);
  if (name === null) continue;
  // Two words: each of them is at least an ordinary word.
  if (form.includes(" ")) continue;
  const had = seen.get(form) ?? new Set();
  had.add(name);
  seen.set(form, had);
}
for (const [form, names] of seen) {
  // A word with two meanings says nothing for sure. It is still not a misheard number or name.
  const real = [...names].filter((n) => n !== "plain" && n !== "made");
  const name =
    real.length === 1 ? real[0] : real.length ? "plain" : names.has("made") ? "made" : "plain";
  (lists[name] ??= []).push(form);
}
let out = `// Made by scripts/build-dialect-words.mjs from data/dialect-words.tsv. Do not edit by hand.\n\n`;
out += `/** Regional and everyday spellings, by what they mean. */\nexport const DIALECT = {\n`;
for (const name of Object.keys(lists).sort())
  out += `  ${name}:\n    "${lists[name].sort().join(" ")}",\n`;
out += `} as const;\n\n`;
const entries = [...numbers].sort(
  (a, b) => Math.min(...a[1].values) - Math.min(...b[1].values) || (a[0] < b[0] ? -1 : 1),
);
const line = (risky) => {
  const by = new Map();
  for (const [form, { values, risky: r }] of entries) {
    const risk =
      r || values.size > 1 || (seen.has(form) && [...seen.get(form)].some((n) => n !== "plain"));
    if (risk !== risky) continue;
    for (const v of values) by.set(v, [...(by.get(v) ?? []), form]);
  }
  return [...by]
    .sort((a, b) => a[0] - b[0])
    .map(([v, f]) => `  [${v}, "${f.join(" ")}"],\n`)
    .join("");
};
out += `/** Spellings of 0 to 99. */\nexport const NUMBER_SPELLINGS: readonly (readonly [number, string])[] = [\n${line(false)}];\n\n`;
out += `/** Also another word or another number somewhere, so only read beside শো, হাজার or a unit. */\nexport const UNSURE_NUMBERS: readonly (readonly [number, string])[] = [\n${line(true)}];\n`;
writeFileSync(new URL("src/packs/dialect-data.ts", root), out);
console.log(Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length])), numbers.size);
