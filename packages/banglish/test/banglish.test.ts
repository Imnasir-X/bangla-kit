import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { banglishToBangla } from "bangla-kit/banglish";
import chat from "../../core/test/fixtures/banglish-chat.json" with { type: "json" };
import { createBanglish, loadBanglish, type BanglishModel } from "../src/index.js";
import { readModel, wordCost } from "../src/model.js";
import { SpellingSearch } from "../src/search.js";

const file = new URL("../model.bin.gz", import.meta.url);
const bytes = new Uint8Array(gunzipSync(readFileSync(file)));
let model: BanglishModel;
beforeAll(async () => {
  model = await loadBanglish();
});
const text = (s: string, opts = {}): string => banglishToBangla(s, { model, ...opts }).text;
const nfc = (s: string): string => s.normalize("NFC");

describe("reading a sentence", () => {
  it.each([
    ["ami boi pore ghumabo", "আমি বই পড়ে ঘুমাবো"],
    ["gach theke pore geche", "গাছ থেকে পড়ে গেছে"],
    ["kajer pore bari jabo", "কাজের পরে বাড়ি যাবো"],
    ["ami pore jabo", "আমি পরে যাবো"],
    ["shrishtite ananda", "সৃষ্টিতে আনন্দ"],
    // English words, by how they sound
    ["driver onek rude", "ড্রাইভার অনেক রুড"],
    ["rider er number ta den", "রাইডার এর নাম্বার টা দেন"],
    ["amar atm card hack", "আমার এটিএম কার্ড হ্যাক"],
    ["ei piece ta cute", "এই পিস টা কিউট"],
    // An ending on an English word, and on a word that the list does not have with it
    ["driverta kothay", "ড্রাইভারটা কোথায়"],
    // Different words, although they sound alike
    ["ekhono pai nai", "এখনো পাই নাই"],
  ])("%s", (input, want) => expect(nfc(text(input))).toBe(nfc(want)));

  it("says what else a word could be, and where it is not sure", () => {
    const { words } = banglishToBangla("ami boi pore ghumabo", { model });
    expect(words).toHaveLength(4);
    expect(words[0]).toMatchObject({ input: "ami", output: "আমি", index: 0, sure: true });
    expect(words[2]?.others.map(nfc)).toContain("পরে");
    expect(banglishToBangla("pore", { model }).words[0]?.sure).toBe(false);
  });

  it("keeps your own words, English and codes", () => {
    const words = { robi: "রবি", net: "নেট প্যাক" };
    expect(text("robi net kharap", { words })).toBe("রবি নেট প্যাক খারাপ");
    expect(text("amar balance koto", { english: "keep" })).toBe("আমার balance কত");
    expect(text("My balance was deducted for no reason.")).toBe(
      "My balance was deducted for no reason.",
    );
    expect(text("*121# https://a.bd 50tk")).toBe("*121# https://a.bd 50টাকা");
    expect(text("ami valo.")).toBe("আমি ভালো।");
  });

  it("leaves what is not a word as it was typed, and is not sure of it", () => {
    for (const odd of ["Xyzzyqqxv", "x", "ka".repeat(30)])
      expect(banglishToBangla(`taka ${odd}`, { model }).words[1]).toMatchObject({
        output: odd,
        sure: false,
      });
    expect(text("")).toBe("");
    expect(model.choose([])).toEqual([]);
  });

  it("gives the same answer the second time", () => {
    const long = "vai amar balance theke taka kete nise keno. net o onek slow";
    expect(text(long)).toBe(text(long));
  });

  it("reads 450 chat messages", () => {
    const clean = (s: string): string => nfc(s).replace(/[?!.,।"'’\u200C\u200D]/g, "");
    let right = 0;
    let words = 0;
    for (const set of ["customers", "friends", "comments"])
      for (const line of readFileSync(new URL(`chat/${set}.tsv`, import.meta.url), "utf8")
        .trim()
        .split("\n")) {
        const [typed, wanted] = line.split("\t") as [string, string];
        const got = text(typed, { dari: false }).trim().split(/\s+/);
        wanted.split(/\s+/).forEach((w, i) => {
          words++;
          right += Number(w.split("/").some((x) => clean(x) === clean(got[i] ?? "")));
        });
      }
    expect(right / words).toBeGreaterThan(0.96);
  }, 60_000);

  // Chat is not what the model learned from, so this is what must not get worse.
  it.each([
    ["seen", 48],
    ["unseen", 48],
  ] as const)("reads the %s chat messages", (set, whole) => {
    const right = (chat[set] as [string, string][]).filter(
      ([input, want]) => nfc(text(input)) === nfc(want),
    );
    expect(right.length).toBeGreaterThanOrEqual(whole);
  });
});

describe("the search", () => {
  const found = readModel(bytes);
  const search = new SpellingSearch(found);
  it("puts the best word first and grows for long words", () => {
    const first = (s: string) => found.words[search.find(s)[0]?.word as number];
    expect(first("bondhu")).toBe("বন্ধু");
    expect(first("bishwobidyaloygulor")).toBe("বিশ্ববিদ্যালয়গুলোর".replace(/য\u09BC/g, "\u09DF"));
    expect(first("bondhu")).toBe("বন্ধু");
  });
  it("does not mind an unknown word before the next one", () => {
    const c = found.words.indexOf("আমি");
    expect(wordCost(found, -1, -1, c)).toBe(found.single[c]);
    expect(wordCost(found, -1, found.words.length, c)).toBeGreaterThan(0);
  });
});

describe("loading the model", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes it packed or not, from an address too", async () => {
    const reads = (m: BanglishModel) => banglishToBangla("boi pore", { model: m }).text;
    expect(reads(await createBanglish(bytes))).toBe(text("boi pore"));
    vi.stubGlobal("fetch", async () => new Response(gzipSync(bytes, { level: 1 })));
    expect(reads(await loadBanglish("https://example.com/model.bin.gz"))).toBe(text("boi pore"));
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(loadBanglish("https://example.com/x")).rejects.toThrow("404");
  });

  it("refuses a file that is not a whole model", async () => {
    const change = (at: number, value: number): Uint8Array => {
      const copy = bytes.slice();
      copy[at] = value;
      return copy;
    };
    await expect(createBanglish(new Uint8Array(3))).rejects.toThrow("not a Banglish model");
    await expect(createBanglish(change(0, 1))).rejects.toThrow("not a Banglish model");
    await expect(createBanglish(change(4, 9))).rejects.toThrow("another version");
    await expect(createBanglish(bytes.subarray(0, -1))).rejects.toThrow("not complete");
    await expect(createBanglish(change(8, (bytes[8] as number) ^ 1))).rejects.toThrow("damaged");
  });
});
