import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LONGEST_LINE,
  readFactory,
  type FactoryEntry,
  type FactoryOptions,
} from "../src/factory.js";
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

  it("asks what happened when money did not change hands", () => {
    expect(asks("রহিমকে পাঁচশো টাকা দেই নাই")).toContain("kind");
    expect(asks("রহিম পাঁচশো টাকা ফেরত দিছে")).toContain("kind");
    expect(asks("রহিম বিশ পিস করে নাই")).toContain("kind");
    expect(asks("সুতা কিনি নাই পাঁচশো টাকার")).toContain("kind");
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
  "tuning-2": { right: 97, wrong: 0 },
  "tuning-3": { right: 98, wrong: 0 },
  "held-out-1": { right: 122, wrong: 0 },
  "held-out-2": { right: 121, wrong: 0 },
  "held-out-3": { right: 129, wrong: 0 },
  "held-out-4": { right: 109, wrong: 1 },
  "held-out-5": { right: 147, wrong: 0 },
  "held-out-6": { right: 151, wrong: 0 },
  "held-out-7": { right: 184, wrong: 2 },
};
/** The same lines, spoken by a computer voice and written down by a speech model. */
const SPOKEN: Record<string, { wrong: number }> = {
  "tuning-1.voice-1": { wrong: 1 },
  "tuning-1.voice-1-noise": { wrong: 2 },
  "tuning-1.voice-2": { wrong: 2 },
  "tuning-2.voice-1": { wrong: 0 },
  "tuning-2.voice-1-noise": { wrong: 0 },
  "tuning-2.voice-2": { wrong: 1 },
  "held-out-3.voice-1": { wrong: 0 },
  "held-out-3.voice-1-noise": { wrong: 3 },
  "held-out-3.voice-2": { wrong: 0 },
  "held-out-5.voice-1": { wrong: 1 },
  "held-out-5.voice-1-noise": { wrong: 3 },
  "held-out-5.voice-2": { wrong: 0 },
  "held-out-7.voice-1": { wrong: 7 },
  "held-out-7.voice-1-noise": { wrong: 11 },
  "held-out-7.voice-2": { wrong: 12 },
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

  it("speech model output is not worse", { timeout: 60_000 }, () => {
    for (const [name, most] of Object.entries(SPOKEN)) {
      const heard = new Map(cases(`spoken/${name}`).map((c) => [c.id, c.heard]));
      expect(run(cases(name.replace(/\..*$/, "")), heard).wrong, name).toBeLessThanOrEqual(
        most.wrong,
      );
    }
  });
});
