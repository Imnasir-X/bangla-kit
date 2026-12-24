import { describe, expect, it } from "vitest";
import {
  createMessageReader,
  extendPack,
  hideNumbers,
  readMessages,
  soundKey,
  TELCO_PACK,
} from "../src/messages.js";
import type { TopicPack } from "../src/messages.js";
import { soundDistance, soundLimit } from "../src/sound.js";
import fixture from "./fixtures/telco-messages.json" with { type: "json" };

const reader = createMessageReader(TELCO_PACK);
const topics = (text: string): string[] => reader.read(text).topics.map((t) => t.id);

describe("soundKey", () => {
  it.each([
    ["টাকা", "taka"],
    ["কেটে", "kete"],
    ["গেছে", "gese", "geche", "gechhe"],
    ["হয়ে", "hoye"],
    ["সমস্যা", "somossa"],
    ["ভালো", "valo", "bhalo"],
    ["নগদ", "nogod"],
    ["শেষ", "shesh", "ses"],
    ["রাজি", "razi", "raji"],
  ])("%s sounds like its spellings", (bangla, ...latin) => {
    for (const l of latin) expect(soundKey(l)).toBe(soundKey(bangla));
  });

  it("reads each letter, and gives nothing for what has no sound", () => {
    expect(soundKey("ঋণ ঐ বিশ্ব সম্বল ব্যাংক বাড়ি বাড\u09BCি আষাঢ় উৎস")).toBeTruthy();
    expect(soundKey("বাড়ি")).toBe(soundKey("বাড\u09BCি"));
    expect(soundKey("123 !")).toBe("");
    expect(soundKey("চাঁদ")).toBe(soundKey("চাদ"));
    expect(() => soundKey(1 as unknown as string)).toThrow(TypeError);
  });

  it("counts a vowel less than a consonant, and asks more of short words", () => {
    expect(soundDistance("taka", "taka")).toBe(0);
    expect(soundDistance("taka", "toka")).toBeLessThan(soundDistance("taka", "tala"));
    expect(soundDistance("", "ab")).toBeCloseTo(1.4);
    expect(soundLimit("taka")).toBeLessThan(soundLimit("netork"));
    expect(soundLimit("bktrsnlm")).toBe(1.6);
  });
});

describe("reading a message", () => {
  it.each([
    "নেট কিনতে চাই",
    "ami net kinte chai",
    "কিন্তু নেট ব্যবহার করি",
    "বন্ধু সিগন্যাল দেখো",
    "kal internet nilam",
    "নেট করছি",
  ])("does not take a common word for a complaint: %s", (text) => {
    expect(topics(text)).toEqual([]);
  });

  it("still reads the complaint beside a common word", () => {
    expect(topics("কিন্তু নেট পাই না")).toEqual(["slow-data"]);
    expect(topics("নেট পাই না")).toEqual(["slow-data"]);
    expect(topics("টাওয়ার নাই")).toEqual(["signal"]);
    expect(topics("সিম কাজ করে না")).toEqual(["sim"]);
    expect(topics("only one bar of signal")).toEqual(["signal"]);
    expect(topics("only 1 bar of signal")).toEqual(["signal"]);
    expect(topics("সিগন্যাল ১ bar")).toEqual(["signal"]);
    expect(topics("signal 4 bar")).toEqual([]);
  });

  it("reads one complaint in any spelling the same way", () => {
    for (const m of ["টাকা কেটে নিছে", "taka kete nise", "tk kete nilo", "You cut my money"])
      expect(topics(m)).toEqual(["money-cut"]);
  });

  it("says which words decided it", () => {
    expect(reader.read("amar net khub slow vai").topics[0]?.because).toEqual(["net", "slow"]);
  });

  it("understands not", () => {
    expect(topics("নেটওয়ার্ক ভালো না")).toEqual(["signal"]);
    expect(reader.read("net speed valo")).toEqual({ topics: [], praise: true });
    expect(topics("network e kono somossa nai")).toEqual([]);
    expect(topics("টাকা রিচার্জ করলাম, আসেনি")).toEqual(["recharge"]);
    expect(topics("The app doesn't open")).toEqual(["app"]);
  });

  it("does not join words from two sentences", () => {
    expect(topics("I bought an app. It is raining today and the train is slow")).toEqual([]);
  });

  it("keeps its score on the messages it was not tuned on", () => {
    let right = 0;
    let wrong = 0;
    let wanted = 0;
    for (const { want, text } of fixture.sets[2] ?? []) {
      const found = topics(text);
      wanted += want.filter((w) => w !== "none" && w !== "praise").length;
      right += found.filter((f) => want.includes(f)).length;
      wrong += found.filter((f) => !want.includes(f)).length;
    }
    expect(wanted).toBe(66);
    expect(right).toBeGreaterThanOrEqual(47);
    expect(wrong).toBeLessThanOrEqual(2);
  });

  it("refuses what is not text", () => {
    expect(() => reader.read(null as unknown as string)).toThrow(TypeError);
  });
});

describe("a pack for another field", () => {
  const bank: TopicPack = {
    id: "bank",
    words: {
      CARD: "card, কার্ড",
      LOST: "হারিয়ে, hariye, lost",
      ATM: "atm",
      NEG: "না, na",
      HOT: "hot line",
    },
    topics: [
      {
        id: "lost-card",
        label: "Lost card",
        labelBn: "কার্ড হারিয়েছে",
        rules: ["CARD LOST -ATM"],
      },
      { id: "help", label: "Help", labelBn: "সাহায্য", rules: ["HOT /2"] },
    ],
  };
  it("needs only words and rules", () => {
    const r = createMessageReader(bank);
    expect(r.read("amar card ta hariye gese").topics[0]?.id).toBe("lost-card");
    expect(r.read("কার্ড হারিয়ে গেছে").topics[0]?.id).toBe("lost-card");
    expect(r.read("card lost in atm").topics).toEqual([]);
    expect(r.read("hot line number").topics[0]?.id).toBe("help");
  });
  it("finds a mistake in a rule at once", () => {
    const broken = { ...bank, topics: [{ id: "x", label: "", labelBn: "", rules: ["CARD LOTS"] }] };
    expect(() => createMessageReader(broken)).toThrow('Unknown idea "LOTS"');
  });
  it("can be taught new words", () => {
    expect(topics("ping onek")).toEqual([]);
    const taught = createMessageReader(
      extendPack(TELCO_PACK, { "slow-data": ["ping"], signal: [] }),
    );
    expect(taught.read("ping onek").topics[0]?.id).toBe("slow-data");
    expect(() => extendPack(TELCO_PACK, { nothing: ["a"] })).toThrow(RangeError);
  });
});

describe("readMessages", () => {
  it("counts, gives examples, and shows what it did not understand", () => {
    const r = readMessages(
      [
        "net khub slow 01712-345678",
        "নেট অনেক স্লো",
        "নেট অনেক স্লো",
        "net slow",
        "internet very slow",
        "khub valo service",
        "ping ping besi",
        "ping 300, call 01712345678",
        " ",
      ],
      TELCO_PACK,
    );
    expect(r.counts).toEqual({ total: 9, problem: 5, praise: 1, unread: 2, empty: 1 });
    expect(r.topics[0]).toMatchObject({ id: "slow-data", count: 5, percent: "55.6" });
    expect(r.topics[0]?.examples).toEqual(["net khub slow •••••••", "নেট অনেক স্লো", "net slow"]);
    expect(r.unread[1]).toBe("ping 300, call •••••••");
    expect(r.unreadWords).toEqual([{ word: "ping", count: 2 }]);
    expect(r.readings).toHaveLength(9);
    expect(readMessages([], TELCO_PACK).topics[0]?.percent).toBe("0.0");
  });

  it("lists the unknown words by how often they come", () => {
    const { unreadWords } = readMessages(["zorp", "blick zorp", "blick zorp"], TELCO_PACK);
    expect(unreadWords.map((w) => [w.word, w.count])).toEqual([
      ["zorp", 3],
      ["blick", 2],
    ]);
  });

  it("hides phone and account numbers, and keeps amounts", () => {
    expect(hideNumbers("+880 1712-345678, ০১৭১২৩৪৫৬৭৮, 1250 taka, 2 GB")).toBe(
      "•••••••, •••••••, 1250 taka, 2 GB",
    );
    for (const n of [
      "+880 (1712) 345678",
      "(01712) 345678",
      "01712.345.678",
      "+880 - 1712 - 345678",
    ])
      expect(hideNumbers(`call ${n} now`)).not.toMatch(/\d/);
  });
});
