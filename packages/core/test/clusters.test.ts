import { describe, expect, it } from "vitest";
import { parseClusters } from "../src/internal/clusters.js";
import { mulberry32, randomText } from "./helpers/prng.js";

const texts = (s: string) => parseClusters(s).map((c) => c.text);

describe("parseClusters", () => {
  it("keeps conjuncts, vowel signs and modifiers with their letter", () => {
    expect(texts("ক্ষমা")).toEqual(["ক্ষ", "মা"]);
    expect(texts("কৌ")).toEqual(["কৌ"]);
    expect(texts("আঁ")).toEqual(["আঁ"]);
    expect(texts("বাংলা")).toEqual(["বাং", "লা"]);
    expect(texts("বাড়ি")).toEqual(["বা", "ড়ি"]);
    expect(texts("প্রিয়")).toEqual(["প্রি", "য়"]);
    expect(texts("স্বাধীনতা")).toEqual(["স্বা", "ধী", "ন", "তা"]);
  });

  it("treats a leading র্ as a reph", () => {
    const [a, b] = parseClusters("কর্ম");
    expect(a?.text).toBe("ক");
    expect(b).toMatchObject({ text: "র্ম", reph: true, consonants: ["ম"] });
  });

  it("র ZWJ ্ য is ra with ya-phala, not a reph", () => {
    const [c] = parseClusters("র‍্যা");
    expect(c).toMatchObject({ reph: false, consonants: ["র", "য"], kars: ["া"] });
  });

  it("a ZWNJ after the hasanta ends the cluster, a ZWJ continues it", () => {
    expect(texts("ক্\u200Cষ")).toEqual(["ক্\u200C", "ষ"]);
    expect(parseClusters("ক্\u200Cষ")[0]?.finalHasanta).toBe(true);
    expect(texts("ক্\u200Dষ")).toEqual(["ক্\u200Dষ"]);
  });

  it("a hasanta at the end of a word stays with its letter", () => {
    expect(parseClusters("হঠাত্")[2]).toMatchObject({ text: "ত্", finalHasanta: true });
    expect(texts("ত্\u200D")).toEqual(["ত্\u200D"]);
    expect(texts("ক্া")).toEqual(["ক্", "া"]);
  });

  it("splits independent vowels, digits, Latin and emoji", () => {
    expect(texts("অআ")).toEqual(["অ", "আ"]);
    expect(parseClusters("অঁ")[0]).toMatchObject({ kind: "bn-vowel", mods: ["ঁ"] });
    expect(texts("a১😀")).toEqual(["a", "১", "😀"]);
    expect(parseClusters("😀")[0]).toMatchObject({ kind: "other", end: 2 });
  });

  it("records nukta letters", () => {
    expect(parseClusters("ড\u09BC")[0]?.consonants).toEqual(["ড\u09BC"]);
  });

  it("concatenating the clusters always gives back the input", () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 500; i++) {
      const s = randomText(rand, 6) + "\u200Dা্\u09BC\u200C";
      expect(texts(s).join("")).toBe(s);
    }
  });
});
