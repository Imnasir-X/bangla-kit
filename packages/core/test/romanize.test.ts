import { describe, expect, it } from "vitest";
import { DISTRICTS, DIVISIONS, romanize, slugify } from "../src/index.js";
import golden from "./fixtures/romanize-golden.json" with { type: "json" };
import { mulberry32, randomBanglaWord, randomText } from "./helpers/prng.js";

describe("romanize: golden", () => {
  for (const w of golden.words) {
    it(`${w.bn}`, () => {
      expect(romanize(w.bn)).toBe(w.simple);
      expect(romanize(w.bn, { scheme: "iso" })).toBe(w.iso);
    });
  }
  it("documented examples", () => {
    expect(romanize("আমার সোনার বাংলা")).toBe("amar sonar bangla");
    expect(romanize("কুমিল্লা")).toBe("Cumilla");
    expect(romanize("মুক্তিযুদ্ধ")).toBe("muktijuddho");
    expect(romanize("বাংলাদেশ", { scheme: "iso" })).toBe("bāṁlādēśa");
  });
  it("uses the official spelling of every district and division", () => {
    for (const d of [...DISTRICTS, ...DIVISIONS]) expect(romanize(d.bn)).toBe(d.en);
  });
});

describe("romanize: rules", () => {
  it("schwa rules R1, R2, R3", () => {
    expect(romanize("কলম", { dictionary: false })).toBe("kolom"); // R3 then medial o, final silent
    expect(romanize("কলকাতা", { dictionary: false })).toBe("kolkata"); // R2
    expect(romanize("ক")).toBe("ko"); // R1 exception: one-cluster word
    expect(romanize("ধর্ম")).toBe("dhormo"); // R1 exception: final conjunct
    expect(romanize("রং")).toBe("rong"); // R1 exception: ং
    expect(romanize("আমরা", { dictionary: false })).toBe("amora"); // known miss, why the word list exists
  });
  it("phala, conjuncts and special letters", () => {
    expect(romanize("বিজ্ঞান")).toBe("bigyan");
    expect(romanize("ব্যাংক", { dictionary: false })).toBe("byangk");
    expect(romanize("স্বাধীনতা", { dictionary: false })).toBe("swadhinota");
    expect(romanize("র‍্যাব")).toBe("ryab");
    expect(romanize("আর্য")).toBe("arjo"); // reph
    expect(romanize("রঙ্গ")).toBe("rongo");
    expect(romanize("অঙ্ক")).toBe("onko");
    expect(romanize("উৎসব")).toBe("utsob"); // khanda ta never takes an inherent vowel
    expect(romanize("সড়ক")).toBe("sorok");
    expect(romanize("ঢ়")).toBe("rho");
    expect(romanize("বয়স")).toBe("boyos");
  });
  it("independent vowels, ঋ, hasanta", () => {
    expect(romanize("ঋণ")).toBe("rin");
    expect(romanize("ঌ")).toBe("li");
    expect(romanize("উত্তর")).toBe("uttor");
    expect(romanize("ক্‌")).toBe("k"); // ZWNJ: final hasanta, no vowel
    expect(romanize("কৃষি")).toBe("krishi");
  });
  it("chandrabindu option", () => {
    expect(romanize("চাঁদ")).toBe("chad");
    expect(romanize("চাঁদ", { chandrabindu: "n" })).toBe("chand");
    expect(romanize("ইঁ", { chandrabindu: "n" })).toBe("in");
    expect(romanize("ইঁ")).toBe("i");
  });
  it("capitalisation", () => {
    expect(romanize("আমার সোনার বাংলা", { capitalize: "first" })).toBe("Amar sonar bangla");
    expect(romanize("আমার সোনার বাংলা", { capitalize: "words" })).toBe("Amar Sonar Bangla");
    expect(romanize("আমার সোনার বাংলা", { capitalize: "none" })).toBe("amar sonar bangla");
  });
  it("passes other text through, converts digits and the danda", () => {
    expect(romanize("iPhone ১৫ প্রো।")).toBe("iPhone 15 pro.");
    expect(romanize("a\u200Db")).toBe("ab");
    expect(romanize("")).toBe("");
    expect(romanize("😀 ক")).toBe("😀 ko");
  });
  it("dictionary can be turned off", () => {
    expect(romanize("কুমিল্লা", { dictionary: false })).toBe("kumilla");
  });
  it("iso: keeps every inherent a, fixed marks, NFC output", () => {
    expect(romanize("কলম", { scheme: "iso" })).toBe("kalama");
    expect(romanize("ঋণ", { scheme: "iso" })).toBe("r\u0325ṇa");
    expect(romanize("কৃষি", { scheme: "iso" })).toBe("kr\u0325ṣi");
    expect(romanize("চাঁদ", { scheme: "iso" })).toBe("cām\u0310da");
    expect(romanize("দুঃখ", { scheme: "iso" })).toBe("duḥkha");
    expect(romanize("ক্‌", { scheme: "iso" })).toBe("k");
    expect(romanize("ইঁ ঌ", { scheme: "iso" })).toBe("im\u0310 l\u0325");
    expect(romanize("কলম", { scheme: "iso" })).toBe(
      romanize("কলম", { scheme: "iso" }).normalize("NFC"),
    );
  });
  it("rejects bad input", () => {
    expect(() => romanize(5 as unknown as string)).toThrow(TypeError);
    expect(() => romanize("ক", { scheme: "x" as "iso" })).toThrow(RangeError);
    expect(() => romanize("ক", { capitalize: "x" as "first" })).toThrow(RangeError);
    expect(() => romanize("ক", { chandrabindu: "x" as "n" })).toThrow(RangeError);
  });
});

describe("romanize: properties", () => {
  const rnd = mulberry32(2024);
  const samples = Array.from({ length: 500 }, () => randomText(rnd, 6));
  it("is deterministic and the iso scheme leaves no Bangla letters", () => {
    for (const s of samples) {
      expect(romanize(s)).toBe(romanize(s));
      expect(romanize(s, { scheme: "iso" })).not.toMatch(/[\u0980-\u09FF]/);
    }
  });
  it("simple output of Bangla words is ASCII", () => {
    for (let i = 0; i < 500; i++) {
      expect(romanize(randomBanglaWord(rnd))).toMatch(/^[ -~]*$/);
    }
  });
});

describe("slugify", () => {
  it("documented examples", () => {
    expect(slugify("আমার সোনার বাংলা")).toBe("amar-sonar-bangla");
    expect(slugify("ঢাকার খবর", { keepBangla: true })).toBe("ঢাকার-খবর");
    expect(slugify("iPhone ১৫ প্রো দাম")).toBe("iphone-15-pro-dam");
  });
  it("separator, emoji, punctuation, accents", () => {
    expect(slugify("আমার সোনার বাংলা", { separator: "_" })).toBe("amar_sonar_bangla");
    expect(slugify("  Hello,   World! 😀 ")).toBe("hello-world");
    expect(slugify("Café déjà vu")).toBe("cafe-deja-vu");
    expect(slugify("কুমিল্লা", { dictionary: false })).toBe("kumilla");
  });
  it("keepBangla keeps র‍্য and clusters, drops stray joiners and converts digits", () => {
    expect(slugify("র‍্যাব ১২ !", { keepBangla: true })).toBe("র‍্যাব-12");
    expect(slugify("\u200Dক\u200D খ", { keepBangla: true })).toBe("ক-খ");
  });
  it("maxLength cuts at a separator, else hard, never ends with a separator", () => {
    expect(slugify("one two three four", { maxLength: 9 })).toBe("one-two");
    expect(slugify("abcdefghij", { maxLength: 4 })).toBe("abcd");
    expect(slugify("ab cd", { maxLength: 3 })).toBe("ab");
    expect(slugify("ক্ষমাপ্রার্থী", { keepBangla: true, maxLength: 5 })).toBe("ক্ষমা");
    expect(slugify("x".repeat(200)).length).toBe(80);
  });
  it("makes unique slugs", () => {
    expect(slugify("a b", { existing: ["a-b"] })).toBe("a-b-2");
    expect(slugify("a b", { existing: new Set(["a-b", "a-b-2"]) })).toBe("a-b-3");
    expect(slugify("a b", { existing: (s) => s !== "a-b-4" && s.startsWith("a-b") })).toBe("a-b-4");
    expect(slugify("a b", { existing: ["x"] })).toBe("a-b");
    expect(slugify("hello world", { maxLength: 8, existing: ["hello"] })).toBe("hello-2");
    expect(slugify("abcdefgh", { maxLength: 8, existing: ["abcdefgh"] })).toBe("abcdef-2");
    expect(slugify("a_b", { separator: "_", existing: ["a_b"] })).toBe("a_b_2");
  });
  it("gives up cleanly", () => {
    expect(() => slugify("a", { existing: () => true })).toThrow(/10,000/);
    expect(() => slugify("a", { maxLength: 1, existing: ["a"] })).toThrow(/too small/);
  });
  it("rejects bad input", () => {
    expect(() => slugify("!!!")).toThrow(/Nothing to slug/);
    expect(() => slugify("")).toThrow(RangeError);
    expect(() => slugify(1 as unknown as string)).toThrow(TypeError);
    expect(() => slugify("a", { maxLength: 0 })).toThrow(RangeError);
    expect(() => slugify("a", { maxLength: 1.5 })).toThrow(RangeError);
    expect(() => slugify("a", { separator: "." as "-" })).toThrow(RangeError);
  });
  it("properties: URL-safe, bounded and idempotent", () => {
    const rnd = mulberry32(77);
    for (let i = 0; i < 500; i++) {
      const s = randomText(rnd, 6);
      let slug: string;
      try {
        slug = slugify(s, { maxLength: 30 });
      } catch (e) {
        expect(e).toBeInstanceOf(RangeError);
        continue;
      }
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(slug.length).toBeLessThanOrEqual(30);
      expect(slugify(slug, { maxLength: 30 })).toBe(slug);
    }
  });

  describe("review fixes", () => {
    it("keepBangla slugs do not split at a ZWNJ and explain a too-small maxLength", () => {
      expect(slugify("ক্\u200Cষ টেস্ট", { keepBangla: true })).toBe("ক্ষ-টেস্ট");
      expect(() => slugify("স্ত্রী", { keepBangla: true, maxLength: 3 })).toThrow(
        /first letter cluster/,
      );
    });
  });
});
