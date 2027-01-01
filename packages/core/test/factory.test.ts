import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LONGEST_LINE,
  readFactory,
  type FactoryEntry,
  type FactoryOptions,
} from "../src/factory.js";
import { spokenSounds } from "../src/internal/heard-guesses.js";
import { soundsOf } from "../src/internal/hearing.js";
import { judge, tally, type Case, type Total } from "./factory/score.js";

const folder = new URL("./factory/", import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, folder), "utf8");
const WORKERS = JSON.parse(read("workers.json")) as Record<
  Case["workers"],
  { id: string; name: string }[]
>;
const cases = (name: string): Case[] =>
  read(`${name}.jsonl`)
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as Case);

const workers = [
  { id: "1", name: "মোঃ রহিম উদ্দিন" },
  { id: "2", name: "শেফালি আক্তার" },
  { id: "3", name: "আব্দুল করিম" },
  { id: "4", name: "করিম মিয়া" },
  { id: "5", name: "মনির হোসেন" },
  { id: "6", name: "মনিরা বেগম" },
  { id: "7", name: "জসিম উদ্দিন" },
  { id: "8", name: "মিজানুর রহমান", aka: ["টিপু"] },
];
const at = (heard: string | string[], more: Partial<FactoryOptions> = {}) =>
  readFactory(heard, { workers, ...more });
/** "advance 2 1500", "pieces 1 200 @5", "absent 7", with ? where it asks. */
const short = (e: FactoryEntry): string => {
  const n = e.amount ?? e.pieces ?? e.hours;
  return [
    e.kind,
    e.everyone ? "all" : e.worker ? `${e.worker.id}${e.worker.sure ? "" : "?"}` : "-",
    n && `${n.value}${n.to ? `..${n.to}` : ""}${n.sure ? "" : "?"}`,
    e.rate && `@${e.rate.value}`,
  ]
    .filter(Boolean)
    .join(" ");
};
const say = (heard: string | string[]): string => at(heard).entries.map(short).join(", ");
const asks = (heard: string): string =>
  at(heard)
    .questions.map((q) => q.about)
    .join(" ");

describe("readFactory", () => {
  it("gives who, what and how much", () => {
    const r = at("শেফালিরে দের হাজার টেকা এডভান্স দিছি");
    expect(r).toMatchObject({ sure: true, questions: [], unknown: [] });
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]).toMatchObject({
      kind: "advance",
      worker: { id: "2", name: "শেফালি আক্তার", heard: "শেফালিরে", sure: true, others: [] },
      amount: { value: 1500, sure: true, others: [], heard: "দের হাজার টেকা" },
      pieces: null,
      rate: null,
      hours: null,
      item: null,
      everyone: false,
      sure: true,
    });
  });

  it.each([
    ["রহিমকে পাঁচশো টাকা দিলাম", "paid 1 500"],
    ["জসিমের বেতন দিছি সারে আট হাজার টাকা", "wage 7 8500"],
    ["রহিম ২০০ পিস কলার করছে, পাঁচ টাকা করে", "pieces 1 200 @5"],
    ["শেফালি তিন ডজন পাঁচটা হাতা লাগাইছে", "pieces 2 41"],
    ["জসিম আড়াই ঘণ্টা ওভারটাইম করছে", "overtime 7 2.5"],
    ["রহিম আসছে, জসিম আসে নাই", "present 1, absent 7"],
    ["আজকে সবাই আসছে", "present all"],
    ["সবাই আসছে জসিম বাদে", "present all, absent 7"],
    ["সুতা কিনছি বারোশো টাকার", "expense - 1200"],
    ["পার্টি পঞ্চাশ হাজার টাকা দিছে", "received - 50000"],
    ["রহিমকে পাঁচশো আর জসিমকে সাতশো টাকা দিছি", "paid 1 500, paid 7 700"],
    ["রহিম আসছে, ওরে দুইশো টাকা দিছি", "present 1, paid 1 200"],
    ["টিপুরে তিনশো টাকা দিলাম", "paid 8 300"],
    ["rahim ke 500 taka dilam", "paid 1 500"],
  ])("%s", (heard, want) => expect(say(heard)).toBe(want));

  it("reads the speech of other areas", () => {
    expect(say("জসিম্মারে আজিয়া ফাঁচশো টেঁয়া দিয়ি")).toBe("paid 7 500"); // Chattogram
    expect(at("রহিম আজিয়া ন আইয়ে")).toMatchObject({ sure: true, entries: [{ kind: "absent" }] });
    expect(say("হেফালি আইজ্জা আইয়ে ন")).toMatch(/^absent 2/); // Noakhali
    expect(say("অহিমোক কাইল তিনশো ট্যাকা দিনু")).toMatch(/^paid 1/); // Rangpur
    expect(say("মিজানে আইজ একশো কুড়ি ফিস কাটছইন")).toBe("pieces 8 120"); // Sylhet
  });

  it("takes the last of two amounts when the first is taken back", () => {
    expect(say("রহিমকে ষোলোশো, না না, সতেরোশো টাকা দিছি")).toBe("paid 1 1700");
    expect(say("রহিমকে, না ধুর, জসিমকে ছয়শো টাকা দিছি")).toBe("paid 7 600");
    expect(say("রহিম চাইছিল দুই হাজার, দিছি আঠারোশো")).toBe("paid 1 1800");
    expect(say("জসিমকে বারোশো টাকা দিছি, বাকি আটশো পরে")).toBe("paid 7 1200");
    expect(say("সুতা চল্লিশ টাকা, খাতা নব্বই টাকা, মোট একশো তিরিশ টাকা")).toBe(
      "expense - 40, expense - 90",
    );
  });

  it("asks when a word beside the number may be a part of it", () => {
    expect(asks("রহিমকে সার্ভে তিন হাজার টাকা দিছি")).toContain("amount");
    expect(asks("জসিমকে সাতশো আশিক টাকা দিছি")).toContain("amount");
    expect(asks("মেশিন ঠিক করছি কিন হাজার একশো টাকায়")).toContain("amount");
    // A lost শো: 33 taka, or 3,300.
    const r = at("লেবেল ছাপালাম তেত্রিশ টাকা");
    expect(r.entries[0]!.amount).toMatchObject({ value: 33, sure: false, others: [3300] });
  });

  it("adds up a hundred and a misheard rest, and asks", () => {
    expect(at("জসিমকে সাতশো আশিক টাকা দিছি").entries[0]!.amount).toMatchObject({
      value: 780,
      sure: false,
      others: [700],
    });
    expect(asks(`রহিমকে ${"9".repeat(400)} টাকা দিছি`)).toContain("line");
  });

  it("asks when two numbers sound the same", () => {
    expect(at("রহিমকে ছয় হাজার তিন টাকা দিছি").entries[0]!.amount!.others).toContain(6300);
    expect(at("রহিমকে ষাটশো টাকা দিছি").entries[0]!.amount!.others).toContain(700);
    expect(at("রহিমকে সত্তর শো টাকা দিছি").entries[0]!.amount!.others).toContain(1700);
    const r = at("রহিমকে তিন চারশো টাকা দিছি");
    expect(r.entries[0]!.amount).toMatchObject({ value: 300, to: 400, sure: false });
    expect(r.questions[0]).toEqual({
      about: "amount",
      entry: 0,
      text: "ঠিক কত? ৩০০ টাকা না ৪০০ টাকা?",
      choices: [
        { label: "৩০০ টাকা", value: 300 },
        { label: "৪০০ টাকা", value: 400 },
      ],
    });
  });

  it("asks which worker, and only offers names from the list", () => {
    const r = at("করিমরে দুইশো টাকা দিছি");
    expect(r.questions).toEqual([
      {
        about: "worker",
        entry: 0,
        text: "কার কথা বলছেন? আব্দুল করিম না করিম মিয়া?",
        choices: [
          { label: "আব্দুল করিম", value: "3" },
          { label: "করিম মিয়া", value: "4" },
        ],
      },
    ]);
    expect(at("ড্রাইভার কামালকে তিনশো টাকা দিছি").entries[0]!.worker).toMatchObject({
      id: null,
      heard: "কামালকে",
      sure: false,
    });
    expect(asks("মনির আরে পাঁচশো টাকা দিছি")).toBe("worker");
    expect(asks("পাঁচশো টাকা এডভান্স নিছে")).toBe("worker");
  });

  it("asks when an amount is not normal for this factory", () => {
    const line = "রহিমকে বিশ হাজার টাকা এডভান্স দিছি";
    expect(at(line).sure).toBe(true);
    const r = at(line, { normal: { advance: [200, 10_000] } });
    expect(r.entries[0]!.amount).toMatchObject({ value: 20_000, sure: false });
    expect(r.questions[0]!.text).toBe("২০,০০০ টাকা, ঠিক তো?");
  });

  it("asks what happened when money came back", () => {
    expect(asks("রহিম পাঁচশো টাকা ফেরত দিছে")).toContain("kind");
  });

  it.each([
    "রহিমকে পাঁচশো টাকা দেই নাই",
    "সুতা কিনি নাই পাঁচশো টাকার",
    "রহিম দুই হাজার টাকা চাইছিল", // asked for
    "জসিমরে কাইল পাঁচশো টাকা দিমু", // promised
    "জসিম রে কইছি কাইল দুই হাজার টাকা দিমু, আইজ হাতে নাই",
    "রহিমের এক হাজার টাকা বাকি আছে", // owed
  ])("writes nothing down, and asks nothing: %s", (line) =>
    expect(at(line)).toMatchObject({ entries: [], questions: [], sure: true }),
  );

  it.each([
    ["জসিম এক হাজার চাইছিল, দেই নাই, রহিমকে পাঁচশো দিলাম", "paid 1 500"],
    ["শেফালির বেতন বারো হাজার, এর মধ্যে আজ দিলাম ছয় হাজার", "wage 2 6000"],
    ["পার্টি চল্লিশ হাজার দিয়া গেল, এহনো ষাইট হাজার পামু", "received - 40000"],
    ["মেশিন সারাতে উনত্রিশশো টাকা লাগল, মিস্তিরি আরও পাঁচশো চেয়েছিল, দিই নাই", "expense - 2900"],
  ])("keeps what was given and leaves the rest: %s", (line, want) => expect(say(line)).toBe(want));

  it("does not write down old news without a question", () => {
    const r = at("রহিম আজ একুশশো টাকা অগ্রিম নিল, গত মাসে নিয়েছিল তিন হাজার");
    expect(r.entries.map(short)).toEqual(["advance 1 2100"]);
    expect(r.questions.map((q) => q.about)).toEqual(["line"]);
  });

  it.each([
    [
      "রহিম তিন ঘণ্টা ওভারটাইম করছে, তাকে নাস্তার জন্য পঞ্চাশ টাকা দিলাম",
      "overtime 1 3, paid 1 50",
    ],
    ["জসিম তিন দিন ছুটির পর আজ এসেছে", "present 7"],
    ["জসিম ডুব মারছে আইজ", "absent 7"],
    ["রহিম আইয়া পড়ছে", "present 1"],
    ["জসিমের হাজিরা দাও", "present 7"],
    ["রহিম দুইশো পিস কলার করছে, আট আনা দরে", "pieces 1 200 @0.5"],
    ["রহিম দুইশো পিস কলার করছে, পিস এক টাকা বিশ পয়সা", "pieces 1 200 @1.2"],
  ])("%s", (heard, want) => expect(say(heard)).toBe(want));

  it.each(["আজ কে কে আসে নাই", "রহিমের কত পাওনা", "জসিম কাল ছুটি নিবে"])(
    "a question or a plan is nothing to write down: %s",
    (line) => expect(at(line)).toMatchObject({ entries: [], questions: [], sure: true }),
  );

  it.each([
    ["করিম ট্রেডার্স বিশ হাজার দিছে", "received - 20000"], // a buyer, not the worker Karim
    ["লাইন তিন আজকে চারশো পিস", "pieces - 400"],
  ])("%s", (heard, want) => expect(say(heard)).toBe(want));

  it("asks when the tail of a number was cut or bent", () => {
    expect(at("সুতা পনেরো শুরু").entries[0]!.amount!.others).toContain(1500);
    expect(at("কাপড় একলা বিশ হাজার").entries[0]!.amount!.others).toContain(120_000);
    expect(asks("ভ্যান ভাড়া সাতশো সা")).toContain("amount");
    expect(at("সুতা হাজার বারোশো হবে").entries[0]!.amount).toMatchObject({ value: 1000, to: 1200 });
    expect(asks("বিশ পিস বাতিল হইছে")).toContain("line");
  });

  it("asks when two people are said and one name is heard", () => {
    expect(asks("জসিম দুজনেরই হাজিরা আছে")).toContain("line");
    expect(asks("রহিম না জসিম ঠিক শুনলাম না, একজন আজ আসেনি")).toContain("line");
    expect(asks("সবুজ নামের হেলপারকে একশো ত্রিশ টাকা দিলাম")).toContain("worker");
  });

  it("compares two texts of the same sound", () => {
    const same = at(["রহিমকে পাঁচশো টাকা দিছি", "রহিমকে পাচশো টাকা দিছি"]);
    expect(same.sure).toBe(true);
    const two = at(["রহিমকে পাঁচশো টাকা দিছি", "রহিমকে সাতশো টাকা দিছি"]);
    expect(two.entries[0]!.amount).toMatchObject({ value: 500, sure: false, others: [700] });
    expect(at(["রহিমকে পাঁচশো টাকা দিছি", "জসিমকে পাঁচশো টাকা দিছি"]).questions[0]!.about).toBe(
      "worker",
    );
    expect(at(["রহিম আসছে", "রহিমকে পাঁচশো টাকা দিছি"]).sure).toBe(false);
    expect(at(["রহিমকে পাঁচশো টাকা দিছি", ""]).sure).toBe(false);
  });

  it("lets three texts of the same sound vote", () => {
    const good = "রহিমকে পাঁচশো টাকা দিছি";
    expect(at([good, good, "রহিমকে পাছ টাকা দিছি"])).toMatchObject({ sure: true });
    expect(say([good, "রহিমকে পাছ টাকা দিছি", good])).toBe("paid 1 500");
    // Another text that is sure of something else stops the vote.
    expect(at([good, good, "রহিমকে সাতশো টাকা দিছি"]).sure).toBe(false);
    expect(at([good, "রহিমকে সাতশো টাকা দিছি", "জসিমকে দুইশো টাকা দিছি"]).sure).toBe(false);
  });

  it("says so when there is nothing to read", () => {
    for (const line of ["", "হ্যালো হ্যালো", "আজকে গরম পড়ছে"])
      expect(at(line)).toMatchObject({ entries: [], sure: false });
    expect(at("").questions[0]!.text).toBe("বোঝা যায়নি। আবার বলুন।");
  });

  it("refuses what is not a line", () => {
    expect(() => at(5 as unknown as string)).toThrow(TypeError);
    expect(() => at([])).toThrow(TypeError);
    expect(() => readFactory("রহিম", {} as FactoryOptions)).toThrow(TypeError);
    expect(() => at("ক".repeat(LONGEST_LINE + 1))).toThrow(RangeError);
  });
});

/** What each file scores today. A change may only make these better. */
const TYPED: Record<string, { right: number; wrong: number }> = {
  "tuning-1": { right: 102, wrong: 0 },
  "tuning-2": { right: 98, wrong: 0 },
  "tuning-3": { right: 98, wrong: 0 },
  "tuning-4": { right: 258, wrong: 1 },
  "held-out-1": { right: 127, wrong: 0 },
  "held-out-2": { right: 126, wrong: 0 },
  "held-out-3": { right: 132, wrong: 0 },
  "held-out-4": { right: 112, wrong: 1 },
  "held-out-5": { right: 161, wrong: 0 },
  "held-out-6": { right: 159, wrong: 0 },
  "held-out-7": { right: 207, wrong: 2 },
  "held-out-8": { right: 172, wrong: 0 },
  "held-out-9": { right: 180, wrong: 0 },
  "held-out-10": { right: 143, wrong: 1 },
};
/** The same lines, spoken by a computer voice and written down by a speech model. */
const SPOKEN: Record<string, { wrong: number }> = {
  "tuning-1.voice-1-noise": { wrong: 1 },
  "tuning-1.voice-1": { wrong: 1 },
  "tuning-1.voice-2": { wrong: 1 },
  "tuning-2.voice-1-noise": { wrong: 0 },
  "tuning-2.voice-1": { wrong: 0 },
  "tuning-2.voice-2": { wrong: 1 },
  "held-out-3.voice-1-noise": { wrong: 3 },
  "held-out-3.voice-1": { wrong: 0 },
  "held-out-3.voice-2": { wrong: 0 },
  "held-out-5.voice-1-noise": { wrong: 3 },
  "held-out-5.voice-1": { wrong: 1 },
  "held-out-5.voice-2": { wrong: 2 },
  "held-out-7.voice-1-noise": { wrong: 4 },
  "held-out-7.voice-1": { wrong: 4 },
  "held-out-7.voice-2": { wrong: 6 },
  "held-out-8.voice-1-noise": { wrong: 3 },
  "held-out-8.voice-1": { wrong: 4 },
  "held-out-8.voice-2": { wrong: 7 },
  "held-out-9.voice-1-noise": { wrong: 2 },
  "held-out-9.voice-1": { wrong: 1 },
  "held-out-9.voice-2": { wrong: 8 },
  "held-out-10.voice-1-noise": { wrong: 3 },
  "held-out-10.voice-1": { wrong: 5 },
  "held-out-10.voice-2": { wrong: 7 },
};
const run = (all: Case[], heard?: Map<string, string>): Total =>
  tally(
    all.map((c) =>
      judge(c, readFactory(heard?.get(c.id) ?? c.heard, { workers: WORKERS[c.workers] })),
    ),
  );

describe("the lines in test/factory", () => {
  it.each(Object.keys(TYPED))("%s is not worse", (name) => {
    const got = run(cases(name));
    expect(got.wrong, name).toBeLessThanOrEqual(TYPED[name]!.wrong);
    expect(got.right, name).toBeGreaterThanOrEqual(TYPED[name]!.right);
  });

  it("reads digits after সাড়ে, পৌনে, দেড় and আড়াই as a speech model writes them", () => {
    const amount = (line: string): unknown[] => {
      const r = readFactory(line, { workers: WORKERS.A });
      return [r.entries[0]?.amount?.value, r.sure];
    };
    expect(amount("চা নাস্তা বাবদ পৌনে 200 গেছে")).toEqual([175, true]);
    expect(amount("সুতা সাড়ে 300 টাকা")).toEqual([350, true]);
    expect(amount("সুতা সাড়ে 3,000 টাকা")).toEqual([3500, true]);
    expect(amount("সুতা দেড় 100 টাকা")).toEqual([150, true]);
    expect(amount("সুতা আড়াই 1000 টাকা")).toEqual([2500, true]);
    expect(amount("পার্টি সাড়ে 10000000 টাকা দিছে")).toEqual([15_000_000, true]);
    expect(amount("সুতা সাড়ে 350 টাকা")[1]).toBe(false);
  });

  it("reads what a small speech model writes for everyday words", () => {
    const read = (line: string): unknown[] => {
      const r = readFactory(line, { workers: WORKERS.A });
      const e = r.entries[0];
      return [e?.worker?.id, (e?.amount ?? e?.pieces ?? e?.hours)?.value, r.sure];
    };
    expect(read("রহিমা রাইতে চায়ের ঘণ্টা ওভারটাইম করছে")).toEqual(["a2", 4, true]);
    expect(read("রহিমা আইস আশি পিশ করছে")).toEqual(["a2", 80, true]);
    expect(read("রহিমা আইসকা 300 তাহা নিজেছে")).toEqual(["a2", 300, true]);
    expect(read("রহিমারে ছই হাজার টাকা দিজেছি")).toEqual(["a2", 6000, true]);
    expect(read("রহিমা চা খাইছে, চায়ের বিল দুইশো টাকা")[1]).toBe(200);
  });

  it("asks when such a word may hide another number, name or no", () => {
    const sure = (line: string): boolean => readFactory(line, { workers: WORKERS.A }).sure;
    expect(sure("রহিমার বিল 2009")).toBe(false); // ঊনত্রিশশো
    expect(sure("রহিমা সৌরাত তিন ঘণ্টা ওভারটাইম করছে")).toBe(false); // সোয়া তিন
    expect(sure("পার্টি আইস কাপড়ে দুই লাখ টাকা দিছে")).toBe(false); // আইজকা পৌনে দুই লাখ
    expect(sure("রহিমারে তিনশো টাকা দেয় না")).toBe(false);
    expect(sure("তহীলিক আইস আড়াইশো টাকা দিছি")).toBe(false);
    expect(sure("আইজকা বিরাশি পিস করছেন")).toBe(false);
  });

  it("offers half of the last word said when সাড়ে was bent", () => {
    const choices = (line: string): unknown[] | undefined =>
      readFactory(line, { workers: WORKERS.A }).questions[0]?.choices.map((c) => c.value);
    expect(choices("রহিমারে শার্ট তিন হাজার টাকা দিছি")).toEqual([3000, 3500, 3250]);
    expect(choices("রহিমারে শার্ট বারো হাজার টাকা দিছি")).toEqual([12000, 12500, 12250]);
    expect(choices("রহিমারে শার্ট বারোশো টাকা দিছি")).toEqual([1200, 1250, 1225]);
    expect(choices("পার্টি শার্ট দুই লাখ টাকা দিছে")).toEqual([200000, 250000, 225000]);
  });

  it("asks, and does not throw, when digits are beside number words", { timeout: 60_000 }, () => {
    for (const eight of ["8", "৮"]) {
      const r = readFactory(`রহিমা ${eight} বিরাশি পিস করছে`, { workers: WORKERS.A });
      expect(r.questions[0]?.choices.map((c) => c.value)).toEqual([8, 82]);
    }
    // Every number beside every other, in digits and in words, glued and not.
    const said =
      "0 8 ৮০ 007 1.5 6,000 99999999999999999999 এক আশি বিরাশি শো হাজার লাখ সাড়ে দেড় ডজন".split(
        " ",
      );
    const units = ["", "টাকা", "পিস"];
    for (const a of said)
      for (const b of said)
        for (const gap of [" ", "", " না "])
          for (const unit of units) {
            const line = `রহিমা ${a}${gap}${b} ${unit}`;
            const r = readFactory(line, { workers: WORKERS.A });
            expect(JSON.stringify([r.entries, r.questions]), line).not.toMatch(/NaN|null,"sure"/);
          }
  });

  describe("puts the likely answers on the buttons when it has to ask", () => {
    const FLOOR = [
      { id: "kalam", name: "আবুল কালাম" },
      { id: "monira", name: "মনিরা বেগম" },
      { id: "salma", name: "সালমা খাতুন" },
      { id: "jasim", name: "জসিম উদ্দিন" },
    ];
    const read = (line: string, more = {}) => readFactory(line, { workers: FLOOR, ...more });
    const buttons = (line: string, about: string): unknown[] | undefined =>
      read(line)
        .questions.find((q) => q.about === about)
        ?.choices.map((c) => c.value);

    it("a worker whose name was bent, and never as sure", () => {
      const r = read("তালামকে তিনশো টাকা দিয়েছি");
      expect(r.entries[0]!.worker).toMatchObject({ id: null, sure: false, others: ["kalam"] });
      expect(r.questions[0]!.choices).toEqual([{ label: "আবুল কালাম", value: "kalam" }]);
      expect(buttons("উনিরা আজ উনশাট পিস পকেট বসিয়েছেন", "worker")?.[0]).toBe("monira");
      // Two of these words are talk, and nobody on the list.
      expect(read("খবর ভালো").entries).toEqual([]);
    });

    it("an amount that is hidden in more than one word", () => {
      expect(buttons("লেবেল ছাপালাম পেট্রিশ টাকা", "amount")).toContain(3500);
      expect(buttons("সালমাকে সোচার হাজার টাকা দিলাম", "amount")).toContain(4250);
      expect(buttons("সালমাকে হাজার দেড়ের টাকা দিলাম", "amount")).toContain(1500);
      expect(buttons("জসিম সোজাস পিসের মতন কাম করছে", "pieces")).toContain(125);
      expect(buttons("পলি কিনছি সাত সুনব্বই টাকার", "amount")).toContain(790);
    });

    it("at most four, and none that is far from what was heard well", () => {
      const normal = { advance: [200, 10_000] };
      const r = read("সালমাকে বিশ হাজার টাকা এডভান্স দিলাম", { normal });
      expect(r.questions[0]!.choices.map((c) => c.value)).toEqual([20_000]);
      for (const line of cases("tuning-1"))
        for (const q of readFactory(line.heard, { workers: WORKERS[line.workers] }).questions)
          expect(q.choices.length, line.heard).toBeLessThanOrEqual(5);
    });

    it("money beside a name is for that person, and may still be something else", () => {
      const r = read("সালমারে আইসি দুই হাজার টেকা দিচ্ছি বেদা");
      expect(r.sure).toBe(false);
      expect(r.entries).toContainEqual(
        expect.objectContaining({
          kind: "paid",
          worker: expect.objectContaining({ id: "salma", sure: false }),
        }),
      );
      expect(r.questions.find((q) => q.about === "kind")!.choices.map((c) => c.value)).toEqual([
        "paid",
        "expense",
        "received",
      ]);
    });

    it("a draft in place of an empty page, with every part of it a question", () => {
      const r = read("জসিম আইজ বারুস্যুট টাকা হাওলাত লোন");
      expect(r.entries).toHaveLength(1);
      expect(r.entries[0]).toMatchObject({
        kind: "advance",
        sure: false,
        worker: { id: "jasim", sure: false },
        amount: { value: 1200, sure: false },
      });
      expect(read("সালমা আইজকাও আহিনায়িকা").entries[0]).toMatchObject({
        kind: "absent",
        sure: false,
        worker: { id: "salma", sure: false },
      });
      const two = read("আজকে সালমা আর জসিম দুজনেই আসে নিন");
      expect(two.entries.map((e) => [e.kind, e.worker?.id, e.sure])).toEqual([
        ["absent", "salma", false],
        ["absent", "jasim", false],
      ]);
    });

    it("lakhs in digits, and a row of digits that is no amount", () => {
      const r = readFactory(["পার্টি 325000 টাকা দিছে", "পার্টি 350000 টাকা দিছে"], {
        workers: FLOOR,
      });
      expect(r.questions[0]!.choices.map((c) => c.value).sort()).toEqual([325_000, 350_000]);
      expect(spokenSounds(325_000)).toBe(soundsOf("তিনলাখপঁচিশহাজার"));
      expect(spokenSounds(1e30)).toBe("");
    });

    it("pieces, when পিস was bent into পিষ, বীজ or বিশ", () => {
      for (const word of ["পিষ", "পিজ", "বীজ"])
        expect(read(`সালমা নব্বই ${word} করছে`), word).toMatchObject({
          sure: true,
          entries: [{ kind: "pieces", worker: { id: "salma" }, pieces: { value: 90 } }],
        });
      // বিশ is a number too, so it is asked about, and 120 stays 120.
      const r = read("সালমা চল্লিশ বিশ কামিজ তুলেছে");
      expect(r.sure).toBe(false);
      expect(r.entries[0]).toMatchObject({ kind: "pieces", pieces: { value: 40, sure: false } });
      expect(read("সালমারে একশো বিশ টাকা দিছি").entries[0]!.amount).toMatchObject({
        value: 120,
        sure: true,
      });
    });

    it("money that was given is no absence, also when its amount was not heard", () => {
      const r = read("সালমা রে আইজা এগারোস্যু টিসা দিচ্ছি");
      expect(r.sure).toBe(false);
      expect(r.entries[0]).toMatchObject({ kind: "paid", worker: { id: "salma", sure: false } });
      expect(buttons("সালমা রে আইজা এগারোস্যু টিসা দিচ্ছি", "amount")).toContain(1100);
    });

    it("someone who did not come, when the name was bent", () => {
      for (const line of [
        "জছিন আজ আসেনি, সালমা আশি পিস করছে",
        "সালমা আশি পিস করছে জছিন আসেনি",
        "জছিন আজ কাজে আসেনি সালমা আশি পিস করছে",
      ]) {
        const r = read(line);
        expect(r.sure, line).toBe(false);
        const absent = r.entries.filter((e) => e.kind === "absent");
        expect(absent, line).toHaveLength(1);
        // Never the worker who was named beside it.
        expect(absent[0]!.worker!.sure && absent[0]!.worker!.id === "salma", line).toBe(false);
        expect([absent[0]!.worker!.id, ...absent[0]!.worker!.others], line).toContain("jasim");
      }
      expect(read("কারেন্ট আসেনি সালমা আশি পিস করছে").sure).toBe(true);
    });

    it("no draft for talk, or for money that was not given", () => {
      for (const line of [
        "আজকে গরম পড়ছে",
        "সালমা দুইস্যু টাকা চাইছিল হুজ্জা রেফাজ",
        "সালমারে টেরাবু টাকা দিমু হুজ্জা রেফাজ",
      ])
        expect(read(line).entries, line).toEqual([]);
    });

    it("asks who, when শাহীনয়ের may be শাহিনুর", () => {
      const workers = [
        { id: "alam", name: "শাহিন আলম" },
        { id: "nur", name: "শাহিনুর বেগম" },
      ];
      const r = readFactory("ওভারটাইম হয়েছে শাহীনয়ের তিন ঘণ্টা", { workers });
      expect(r.questions[0]!.choices.map((c) => c.value)).toEqual(["alam", "nur"]);
    });
  });

  it("asks when two hearings give another rate for a piece", () => {
    const line = (rate: string): string => `রহিমা ২০০ পিস সেলাই করছে ${rate}`;
    const read = (...rates: string[]): unknown[] => {
      const r = readFactory(rates.map(line), { workers: [{ id: "a", name: "রহিমা খাতুন" }] });
      return [r.sure, r.questions[0]?.about, r.questions[0]?.choices.map((c) => c.value)];
    };
    const [five, six] = ["পাঁচ টাকা করে", "ছয় টাকা করে"];
    expect(read(five, five)).toEqual([true, undefined, undefined]);
    expect(read(five, six)).toEqual([false, "rate", [5, 6]]);
    expect(read(five, "")).toEqual([false, "rate", [5]]);
    expect(read(five, five, six)).toEqual([false, "rate", [5, 6]]);
  });

  it("asks when one half of a line was not heard", () => {
    const sure = (line: string): boolean => readFactory(line, { workers: WORKERS.A }).sure;
    // The first amount is gone, and the second was only asked for.
    expect(sure("রহিমাকে খাজার দিলাম বাসা ভাড়ার জন্য তিন হাজার চেয়েছে")).toBe(false);
    expect(sure("রহিমাকে দুইশ টাকা দিলাম না না রিশো দিয়েছি")).toBe(false);
    expect(sure("সুতা বার্সন না না পনের")).toBe(false);
    expect(sure("সুতা বারোশো, না না, পনেরোশো")).toBe(true);
    expect(sure("পোলো প্যাকিং 150টি শার্ট সেলাই 300 টাকা")).toBe(false);
    expect(sure("দুই ডজন সুই নব্বই টাকা")).toBe(true);
    // Taken off the wage, late, and off tomorrow: none of them is what it looks like.
    expect(sure("রহিমার বেতন থেকে দুইশ কাটলাম")).toBe(false);
    expect(sure("রহিমা আধা ঘণ্টা বেরিতে আসছে")).toBe(false);
    expect(sure("কাল রহিমা ছুটি নিয়ে")).toBe(false);
    expect(sure("কাল রহিমা ছুটি নিছে")).toBe(true);
    expect(sure("কাল রহিমা ছুটি নিয়ে বাড়ি গেছিল")).toBe(true);
  });

  it.each(Object.entries(SPOKEN))(
    "speech model output is not worse: %s",
    { timeout: 60_000 },
    (name, most) => {
      const heard = new Map(cases(`spoken/${name}`).map((c) => [c.id, c.heard]));
      expect(run(cases(name.replace(/\..*$/, "")), heard).wrong).toBeLessThanOrEqual(most.wrong);
    },
  );

  it("three hearings of one recording are wrong less often than one", { timeout: 60_000 }, () => {
    const hear = (more: string): Map<string, string> =>
      new Map(cases(`spoken/held-out-8.voice-1${more}`).map((c) => [c.id, c.heard]));
    const all = ["", "-slow", "-fast"].map(hear);
    const lines = cases("held-out-8");
    const three = tally(
      lines.map((c) =>
        judge(
          c,
          readFactory(
            all.map((h) => h.get(c.id) ?? ""),
            { workers: WORKERS[c.workers] },
          ),
        ),
      ),
    );
    expect(three.wrong).toBeLessThan(run(lines, all[0]).wrong);
  });
});
