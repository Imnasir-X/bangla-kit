// Measures Banglish on the 450 chat messages in packages/banglish/test/chat. Build the packages, then run:
//   node scripts/measure-chat.mjs odd|even [show]
// Tune on the odd lines only. The numbers in docs/banglish.md come from the even ones.
import { readFileSync } from "node:fs";
import { loadBanglish } from "../packages/banglish/dist/index.js";
import { banglishToBangla } from "../packages/core/dist/banglish.js";

const [, , half = "odd", show] = process.argv;
const folder = new URL("../packages/banglish/test/chat/", import.meta.url);
const clean = (s) => s.normalize("NFC").replace(/[?!.,।"'’\u200C\u200D]/g, "");
const model = await loadBanglish();
for (const [name, reader] of [
  ["Without the model", undefined],
  ["With the model", model],
]) {
  const all = { right: 0, words: 0, whole: 0, messages: 0 };
  for (const set of ["customers", "friends", "comments"]) {
    const messages = readFileSync(new URL(`${set}.tsv`, folder), "utf8")
      .trim()
      .split("\n")
      .filter((_, i) => i % 2 === (half === "even" ? 1 : 0));
    const sum = { right: 0, words: 0, whole: 0, messages: messages.length };
    for (const line of messages) {
      const [typed, wanted] = line.split("\t");
      const got = banglishToBangla(typed, { model: reader, dari: false }).text.trim().split(/\s+/);
      const want = wanted.trim().split(/\s+/);
      const wrong = want.filter(
        (w, i) => !w.split("/").some((x) => clean(x) === clean(got[i] ?? "")),
      );
      sum.words += want.length;
      sum.right += want.length - wrong.length;
      sum.whole += wrong.length === 0;
      if (show && reader && wrong.length > 0)
        console.log(`${typed}\n  ${got.join(" ")}\n  ${want.join(" ")}`);
    }
    for (const k in all) all[k] += sum[k];
    print(`  ${set}`, sum);
  }
  print(name, all);
}
function print(name, { right, words, whole, messages }) {
  const share = ((right / words) * 100).toFixed(1);
  console.log(
    `${name}: ${share}% of ${words} words, ${whole} of ${messages} messages without a mistake`,
  );
}
