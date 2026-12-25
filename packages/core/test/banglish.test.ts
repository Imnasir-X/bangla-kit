import { describe, expect, it } from "vitest";
import { banglishToBangla } from "../src/banglish.js";
import { BanglishSearch } from "../src/internal/banglish-search.js";
import fixture from "./fixtures/banglish-chat.json" with { type: "json" };

const text = (s: string, opts?: Parameters<typeof banglishToBangla>[1]): string =>
  banglishToBangla(s, opts).text;
const word = (s: string) => banglishToBangla(s).words[0]!;

describe("banglishToBangla", () => {
  it.each([
    ["ami tomake bhalobashi", "আমি তোমাকে ভালোবাসি"],
    ["taka kete nise keno", "টাকা কেটে নিছে কেন"],
    ["ALLAH bhorosha", "আল্লাহ ভরসা"],
    ["Ma'r shorir kharap", "মার শরীর খারাপ"],
    ["valooooo", "ভালো"],
    ["amar kmn lagtese", "আমার কেমন লাগতেছে"],
    ["shikkhok biggan porichalona", "শিক্ষক বিজ্ঞান পরিচালনা"],
    ["bekti bishwo podma", "ব্যক্তি বিশ্ব পদ্মা"],
    ["bangla ongko shongkha", "বাংলা অঙ্ক সংখ্যা"],
  ])("%s", (input, want) => expect(text(input)).toBe(want));

  it("reads English words that people mix in, with Bangla endings", () => {
    expect(text("networker obostha")).toBe("নেটওয়ার্কের অবস্থা");
    expect(text("phoneta companyer coffeete appe codeo")).toBe("ফোনটা কোম্পানির কফিতে অ্যাপে কোডও");
    expect(text("amar balance koto", { english: "keep" })).toBe("আমার balance কত");
  });

  it("leaves English sentences, links and codes alone", () => {
    for (const same of [
      "My balance was deducted for no reason.",
      "I love you",
      "https://robi.com.bd/taka",
      "help@gp.com",
      "robi.com.bd",
      "*121#",
      "9AB7CD2X",
      "@amar_nam #taka",
      "আমি ভালো আছি।",
      "",
    ])
      expect(text(same)).toBe(same);
    expect(text("My balance was deducted. taka ferot den")).toBe(
      "My balance was deducted. টাকা ফেরত দেন",
    );
  });

  it("handles numbers and what follows them", () => {
    expect(text("50tk 5gb 01712345678")).toBe("50টাকা 5জিবি 01712345678");
    expect(text("50 taka", { digits: "bangla" })).toBe("৫০ টাকা");
    expect(text("50tk", { digits: "bangla" })).toBe("৫০টাকা");
  });

  it("ends a Bangla sentence with a dari", () => {
    expect(text("ami valo. tumi?\nha.")).toBe("আমি ভালো। তুমি?\nহ্যাঁ।");
    expect(text("ami valo.", { dari: false })).toBe("আমি ভালো.");
    expect(text("ami valo...")).toBe("আমি ভালো...");
  });

  it("uses your own words first", () => {
    const words = { Robi: "রবি", taka: "টাকাটা" };
    const r = banglishToBangla("robi taka", { words });
    expect(r.text).toBe("রবি টাকাটা");
    expect(r.words.every((w) => w.sure)).toBe(true);
  });

  it("says where it is not sure, and what else the word could be", () => {
    const [ami, pore] = banglishToBangla("ami pore").words;
    expect(ami).toEqual({
      input: "ami",
      output: "আমি",
      index: 0,
      sure: true,
      others: expect.any(Array),
    });
    expect(pore).toMatchObject({ output: "পরে", index: 4, sure: false });
    expect(pore?.others).toContain("পড়ে");
  });

  it("finds words with endings that are not in the list", () => {
    expect(word("kagojgulote").output).toBe("কাগজগুলোতে");
  });

  it("builds unknown words letter by letter, and says it is not sure", () => {
    expect(word("protipodarther")).toMatchObject({ output: "প্রতিপদার্থের", sure: false });
    expect(word("kumontrona").sure).toBe(false);
    // A letter typed twice does not have to be there twice.
    expect(word("protipodarrther").sure).toBe(false);
    expect(word("protipodarrther").output).toBe("প্রতিপদার্থের");
  });

  it("does not guess at what is not a word", () => {
    expect(word("x")).toMatchObject({ output: "x", sure: false });
    expect(word("Xyzzyqqxv").sure).toBe(false);
    const long = "ka".repeat(30);
    expect(word(long)).toMatchObject({ output: long, sure: false });
    expect(banglishToBangla("Robi r GP").words[2]).toMatchObject({ output: "GP", sure: false });
  });

  it("gives the place of every word in the input", () => {
    const input = "hello. kemon acho?\n5gb nilam @me https://a.bd bhai";
    for (const w of banglishToBangla(input).words)
      expect(input.slice(w.index, w.index + w.input.length)).toBe(w.input);
  });

  it("refuses what is not text", () => {
    expect(() => banglishToBangla(5 as unknown as string)).toThrow(TypeError);
  });

  // Written by us, so easier than real chat. docs/banglish.md has the numbers on other people's writing.
  it.each([
    ["seen", 50, 49],
    ["unseen", 50, 48],
  ] as const)("reads the %s chat messages", (set, total, whole) => {
    const list = fixture[set] as [string, string][];
    expect(list).toHaveLength(total);
    const right = list.filter(([input, want]) => text(input).normalize() === want.normalize());
    expect(right.length).toBeGreaterThanOrEqual(whole);
  });
});

describe("BanglishSearch", () => {
  it("gives nothing when no word is near", () => {
    expect(new BanglishSearch([], []).find("k")).toEqual([]);
  });
  it("puts the more common of two equal spellings first", () => {
    const search = new BanglishSearch(["তার", "তাঁর"].sort(), [5, 1]);
    expect(search.find("tar")[0]?.word).toBe(["তার", "তাঁর"].sort()[1]);
  });

  it("reads Banglish with a lot of English in it", () => {
    expect(banglishToBangla("I need balance koto").text).toMatch(/ব্যালেন্স কত$/);
    expect(banglishToBangla("I need help with my account").text).toBe(
      "I need help with my account",
    );
  });
});
