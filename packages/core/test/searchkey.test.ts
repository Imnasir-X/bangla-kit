import { describe, expect, it } from "vitest";
import {
  LOOSE_FOLDS,
  banglaSearchKey,
  banglaSortKey,
  compareBangla,
  normalizeBangla,
} from "../src/index.js";
import golden from "./fixtures/sort-golden.json";
import { mulberry32, randomJunkText, randomText } from "./helpers/prng.js";

describe("banglaSearchKey", () => {
  it("makes look-alike strings equal", () => {
    expect(banglaSearchKey("বাড়ি\u200B")).toBe(banglaSearchKey("বাড়ি"));
    expect(banglaSearchKey("বা\u09DCি")).toBe(banglaSearchKey("বাড\u09BCি"));
    expect(banglaSearchKey("ে" + "ক")).toBe(banglaSearchKey("কে"));
    expect(banglaSearchKey("র\u200D্যাব")).toBe(banglaSearchKey("র্যাব"));
    expect(banglaSearchKey("ক্\u200Dষ")).toBe(banglaSearchKey("ক্ষ"));
  });

  it("folds digits, case, punctuation and spaces", () => {
    expect(banglaSearchKey("  ঢাকা,   ২০২৬! Hello-World ")).toBe("ঢাকা 2026 hello world");
    expect(banglaSearchKey("")).toBe("");
  });

  it("keeps different words apart by default", () => {
    expect(banglaSearchKey("শ্রেণী")).not.toBe(banglaSearchKey("শ্রেণি"));
    expect(banglaSearchKey("দিন")).not.toBe(banglaSearchKey("দীন"));
  });

  it("loose mode matches common spelling variants", () => {
    const loose = (s: string) => banglaSearchKey(s, { loose: true });
    expect(loose("শ্রেণী")).toBe(loose("শ্রেণি"));
    expect(loose("দিন")).toBe(loose("দীন"));
    expect(loose("সাল")).toBe(loose("শাল"));
    expect(loose("কাণ")).toBe(loose("কান"));
    expect(loose("যাই")).toBe(loose("জাই"));
    expect(loose("চাঁদ")).toBe(loose("চাদ"));
    expect(loose("হঠাৎ")).toBe(loose("হঠাত"));
    expect(loose("ঈশ্বর")).toBe(loose("ইশ্বর"));
    expect(loose("মূল")).toBe(loose("মুল"));
    expect(loose("উষা")).toBe(loose("ঊষা"));
    expect(loose("বাংলা")).toBe(loose("বাঙলা"));
    expect(loose("হঠাত্")).toBe(loose("হঠাত"));
    expect(loose("ড়")).toBe(loose("ঢ়"));
  });

  it("য় is not folded into য", () => {
    expect(banglaSearchKey("য়", { loose: true })).not.toBe(banglaSearchKey("জ", { loose: true }));
    expect(LOOSE_FOLDS.length).toBeGreaterThan(5);
  });

  it("is idempotent on 2,000 seeded junk strings", () => {
    const rand = mulberry32(5);
    for (let i = 0; i < 2000; i++) {
      const s = randomJunkText(rand, 4);
      const k = banglaSearchKey(s);
      expect(banglaSearchKey(k), JSON.stringify(s)).toBe(k);
      const l = banglaSearchKey(s, { loose: true });
      expect(banglaSearchKey(l, { loose: true }), JSON.stringify(s)).toBe(l);
    }
  });

  it("ignores invisible characters and normalisation (1,000 seeded strings)", () => {
    const rand = mulberry32(6);
    const noise = ["\u200B", "\uFEFF", "\u200E", "\u00AD"];
    for (let i = 0; i < 1000; i++) {
      const clean = randomText(rand, 4);
      let noisy = clean;
      for (let n = 0; n < 3; n++) {
        const at = Math.floor(rand() * (noisy.length + 1));
        noisy = noisy.slice(0, at) + noise[Math.floor(rand() * noise.length)] + noisy.slice(at);
      }
      expect(banglaSearchKey(noisy), JSON.stringify(noisy)).toBe(banglaSearchKey(clean));
      expect(banglaSearchKey(normalizeBangla(noisy))).toBe(banglaSearchKey(clean));
    }
  });

  it("throws on non-strings", () => {
    expect(() => banglaSearchKey(1 as unknown as string)).toThrow(TypeError);
    expect(() => banglaSortKey(1 as unknown as string)).toThrow(TypeError);
  });
});

describe("compareBangla", () => {
  it("sorts the golden word list in dictionary order, whatever the input order", () => {
    const words: string[] = golden.words;
    for (const seed of [1, 2, 3]) {
      const rand = mulberry32(seed);
      const shuffled = [...words].sort(() => rand() - 0.5);
      expect(shuffled.sort(compareBangla)).toEqual(words);
    }
  });

  it("places the modifiers, vowels, consonants, signs and conjuncts as documented", () => {
    expect(["কৌ", "ক্ষ", "কা", "কখন", "কং", "ক"].sort(compareBangla)).toEqual([
      "ক",
      "কং",
      "কখন",
      "কা",
      "কৌ",
      "ক্ষ",
    ]);
    expect(["ডাল", "ড়াল", "ঢাল"].sort(compareBangla)).toEqual(["ডাল", "ড়াল", "ঢাল"]);
    expect(["তা", "ৎ", "থা"].sort(compareBangla)).toEqual(["তা", "ৎ", "থা"]);
    expect(["য়া", "যা", "রা"].sort(compareBangla)).toEqual(["যা", "য়া", "রা"]);
  });

  it("puts other scripts after Bangla, and is a consistent comparison", () => {
    expect(["abc", "আম", "৫", "5"].sort(compareBangla)).toEqual(
      ["আম", "৫", "5", "abc"].sort(compareBangla),
    );
    expect(compareBangla("আম", "abc")).toBe(-1);
    expect(compareBangla("abc", "আম")).toBe(1);
    expect(compareBangla("আম", "আম")).toBe(0);
    expect(compareBangla("আম", "আম\u200B")).not.toBe(0);
  });

  it("matches Intl.Collator on the golden list apart from documented differences", () => {
    const c = new Intl.Collator("bn");
    if (c.resolvedOptions().locale !== "bn") return;
    const sorted = [...golden.words].sort(c.compare);
    const mine: string[] = golden.words;
    const diffs = mine.filter((w, i) => sorted[i] !== w);
    // Documented: ICU versions differ on where conjuncts and the nukta letters fall.
    expect(diffs.length).toBeLessThanOrEqual(4);
  });
});
