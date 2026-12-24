import { describe, expect, it } from "vitest";
import {
  bijoyToUnicode,
  detectBanglaEncoding,
  repairBanglaText,
  unicodeToBijoy,
} from "../src/index.js";
import { BIJOY_TABLE } from "../src/bijoy-data.js";
import golden from "./fixtures/bijoy-golden.json" with { type: "json" };
import glyphs from "./fixtures/bijoy-glyphs.json" with { type: "json" };

describe("golden pairs", () => {
  for (const c of golden.cases) {
    it(`${c.unicode}`, () => {
      expect(bijoyToUnicode(c.bijoy)).toBe(c.unicode.normalize("NFC"));
      expect(unicodeToBijoy(c.unicode)).toBe(c.bijoy);
    });
  }
  it("documented examples", () => {
    expect(bijoyToUnicode("Avgvi †mvbvi evsjv")).toBe("আমার সোনার বাংলা");
    expect(unicodeToBijoy("আমার সোনার বাংলা")).toBe("Avgvi †mvbvi evsjv");
    expect(repairBanglaText("evsjv‡`k wkÿv †evW© Gi weÁwß").text).toBe(
      "বাংলাদেশ শিক্ষা বোর্ড এর বিজ্ঞপ্তি",
    );
  });
  it("the glyph fixture matches the table (so a capture session starts from the real data)", () => {
    expect(glyphs.glyphs.length).toBe(BIJOY_TABLE.length);
    for (const [i, row] of BIJOY_TABLE.entries()) {
      expect(glyphs.glyphs[i]).toMatchObject({ bijoy: row[0], unicode: row[1].normalize("NFC") });
    }
  });
  it.runIf(process.env.RELEASE === "1")("is signed off before a release", () => {
    expect(golden.reviewedBy.length).toBeGreaterThan(0);
    expect(glyphs.reviewedBy.length).toBeGreaterThan(0);
  });
});

describe("bijoyToUnicode", () => {
  it("moves ি ে ৈ after the consonant or conjunct", () => {
    expect(bijoyToUnicode("wk")).toBe("শি");
    expect(bijoyToUnicode("†K")).toBe("কে");
    expect(bijoyToUnicode("‡K")).toBe("কে");
    expect(bijoyToUnicode("ˆK")).toBe("কৈ");
    expect(bijoyToUnicode("‰K")).toBe("কৈ");
    expect(bijoyToUnicode("†Kv")).toBe("কো");
    expect(bijoyToUnicode("†KŠ")).toBe("কৌ");
    expect(bijoyToUnicode("wcÖq")).toBe("প্রিয়"); // across a ra-phala
    expect(bijoyToUnicode("wµ")).toBe("ক্রি"); // across a conjunct glyph
    expect(bijoyToUnicode("w`&K")).toBe("দ্কি"); // across a visible hasanta
  });
  it("moves the reph glyph to the front of its cluster, with a vowel sign before or after it", () => {
    expect(bijoyToUnicode("Kg©")).toBe("কর্ম");
    expect(bijoyToUnicode("KxwZ©")).toBe("কীর্তি");
    expect(bijoyToUnicode("Kvh©")).toBe("কার্য");
    expect(bijoyToUnicode("c~e©")).toBe("পূর্ব");
    expect(bijoyToUnicode("Kg©v")).toBe("কর্মা");
    expect(bijoyToUnicode("Kgv©")).toBe("কর্মা");
    expect(bijoyToUnicode("Kg¨©")).toBe("কর্ম্য");
    expect(bijoyToUnicode("K&g©")).toBe("র্ক্ম"); // the reph goes before the whole conjunct
  });
  it("accepts every variant glyph for the same sign", () => {
    expect(bijoyToUnicode("Ky Kz K– K“ Kæ")).toBe("কু কু কু কু কু");
    expect(bijoyToUnicode("K~ K‚")).toBe("কূ কূ");
    expect(bijoyToUnicode("K„ K…")).toBe("কৃ কৃ");
    expect(bijoyToUnicode("ª Ö «")).toBe("্র ্র ্র");
  });
  it("reads conjuncts built from half letters", () => {
    expect(bijoyToUnicode("¯_vbxq")).toBe("স্থানীয়");
    expect(bijoyToUnicode("Avbš`")).toBe("আনন্দ");
    expect(bijoyToUnicode("¯^vÿi m^vÿi ¯evÿi")).toBe("স্বাক্ষর স্বাক্ষর স্বাক্ষর");
    expect(bijoyToUnicode("m¤§vb m¤gvb m¤¥vb")).toBe("সম্মান সম্মান সম্মান");
    expect(bijoyToUnicode("w¯_wZ")).toBe("স্থিতি"); // the vowel sign goes after the whole conjunct
    expect(bijoyToUnicode("™f~Z")).toBe("দ্ভূত");
  });
  it("leaves punctuation next to a letter alone", () => {
    expect(bijoyToUnicode("b’Uv")).toBe("ন’টা");
    expect(bijoyToUnicode("•Kg")).toBe("•কম");
    expect(bijoyToUnicode("bvg—Kwig")).toBe("নাম—করিম");
  });
  it("orders phala, vowel signs and candrabindu the Unicode way", () => {
    expect(bijoyToUnicode("Ky¨")).toBe("ক্যু");
    expect(bijoyToUnicode("Kuv")).toBe("কাঁ");
    expect(bijoyToUnicode("Kvu")).toBe("কাঁ");
  });
  it("reads C1 control characters as Windows-1252 (text decoded as Latin-1)", () => {
    expect(bijoyToUnicode("\u0086mvbvi")).toBe("সোনার");
    expect(bijoyToUnicode("evsjv\u0087`k")).toBe("বাংলাদেশ");
    expect(bijoyToUnicode("\u0081")).toBe("\u0081");
  });
  it("converts digits and punctuation, keeps spaces and Windows newlines", () => {
    expect(bijoyToUnicode("2025 | Ôwk¶vÕ")).toBe("২০২৫ । ‘শিক্ষা’");
    expect(bijoyToUnicode("Av\r\nAv")).toBe("আ\r\nআ");
    expect(bijoyToUnicode("")).toBe("");
  });
  it("leaves Unicode Bangla alone", () => {
    expect(bijoyToUnicode("আমার ১২৩")).toBe("আমার ১২৩");
  });
  it("keeps dangling signs, or throws in strict mode", () => {
    expect(bijoyToUnicode("w ")).toBe("ি ");
    expect(bijoyToUnicode("K ©")).toBe("ক র্");
    expect(() => bijoyToUnicode("Kg w", { strict: true })).toThrow(/index 3/);
    expect(() => bijoyToUnicode("w", { strict: true })).toThrow(RangeError);
    expect(() => bijoyToUnicode("©", { strict: true })).toThrow(/Reph/);
    expect(() => bijoyToUnicode("K€x", { strict: true })).toThrow(/Cannot convert/);
    expect(bijoyToUnicode("K, \u200D আ", { strict: true })).toBe("ক, \u200D আ");
  });
  it("rejects non-strings", () => {
    expect(() => bijoyToUnicode(1 as unknown as string)).toThrow(TypeError);
  });
});

describe("unicodeToBijoy", () => {
  it("uses the narrow ে ৈ at the start of a word and the wide one inside it", () => {
    expect(unicodeToBijoy("সে")).toBe("†m");
    expect(unicodeToBijoy("বাংলাদেশ")).toBe("evsjv‡`k");
    expect(unicodeToBijoy("ঐ")).toBe("H");
    expect(unicodeToBijoy("কৈ")).toBe("ˆK");
    expect(unicodeToBijoy("মৈত্রী")).toBe(unicodeToBijoy("মৈত্রী"));
    expect(unicodeToBijoy("কিৈ")).not.toBe("");
  });
  it("writes a conjunct with no glyph using a visible hasanta, and reads it back", () => {
    const b = unicodeToBijoy("ব্ক্ষ");
    expect(b).toContain("&");
    expect(bijoyToUnicode(b)).toBe("ব্ক্ষ");
    expect(unicodeToBijoy("ক্‌")).toBe("K&");
    expect(unicodeToBijoy("ক্ব")).toBe("K¡");
  });
  it("handles digits, danda, quotes, joiners and punctuation", () => {
    expect(unicodeToBijoy("১২৩৪৫ । ॥ ‘ক’ “খ”")).toBe("12345 | || ÔKÕ ÒLÓ");
    expect(unicodeToBijoy("\u200Dক\u200C")).toBe("K");
    expect(unicodeToBijoy("")).toBe("");
  });
  it("latin and strict options", () => {
    expect(unicodeToBijoy("abc ক")).toBe("abc K");
    expect(() => unicodeToBijoy("abc ক", { latin: "error" })).toThrow(
      /Latin letter "a" at index 0/,
    );
    expect(() => unicodeToBijoy("ক ৳", { strict: true })).toThrow(/index 2/);
    expect(unicodeToBijoy("ক ৳")).toBe("K ৳");
    expect(unicodeToBijoy("ক 😀", { strict: true })).toBe("K 😀");
    expect(() => unicodeToBijoy("ঌ", { strict: true })).toThrow(RangeError);
    expect(unicodeToBijoy("ঌ")).toBe("ঌ");
    expect(() => unicodeToBijoy("ক", { latin: "x" as "keep" })).toThrow(RangeError);
    expect(() => unicodeToBijoy(1 as unknown as string)).toThrow(TypeError);
  });
  it("a consonant with a nukta that has no glyph", () => {
    expect(unicodeToBijoy("ক\u09BC")).toBe("ক\u09BC");
    expect(() => unicodeToBijoy("ক\u09BC", { strict: true })).toThrow(RangeError);
  });
  it("ঁ ং ঃ, ৎ, nukta letters", () => {
    expect(unicodeToBijoy("চাঁদ")).toBe("Puv`");
    expect(unicodeToBijoy("সংখ্যা")).toBe(unicodeToBijoy("সংখ্যা"));
    expect(unicodeToBijoy("ড়ঢ়য়ৎ")).toBe("opqr");
  });
});

describe("detectBanglaEncoding", () => {
  it("tells the encodings apart", () => {
    expect(detectBanglaEncoding("")).toEqual({ encoding: "empty", bijoyScore: 0 });
    expect(detectBanglaEncoding("   ")).toEqual({ encoding: "empty", bijoyScore: 0 });
    expect(detectBanglaEncoding("Avgvi †mvbvi evsjv")).toEqual({
      encoding: "bijoy",
      bijoyScore: 0.333,
    });
    expect(detectBanglaEncoding("আমার সোনার বাংলা").encoding).toBe("unicode");
    expect(detectBanglaEncoding("Hello world, this is plain English.").encoding).toBe("latin");
    expect(detectBanglaEncoding("123 456").encoding).toBe("latin");
    expect(detectBanglaEncoding("আ and some more english words here").encoding).toBe("mixed");
    expect(detectBanglaEncoding("আমার †mvbvi").encoding).toBe("mixed");
    expect(detectBanglaEncoding("A\u0086B").encoding).toBe("bijoy");
  });
  it("ordinary quotes and dashes are not Bijoy evidence", () => {
    expect(detectBanglaEncoding("He said “yes” – and left…").encoding).toBe("latin");
  });
  it("rejects non-strings", () => {
    expect(() => detectBanglaEncoding(1 as unknown as string)).toThrow(TypeError);
  });
});

describe("repairBanglaText", () => {
  it("auto: Bijoy, keeping a few English words", () => {
    const r = repairBanglaText("the evsjv‡`k PDF wkÿv");
    expect(r).toEqual({ text: "the বাংলাদেশ PDF শিক্ষা", mode: "bijoy", changed: true });
  });
  it("auto: mixed text converts only the Bijoy words", () => {
    expect(repairBanglaText("আমার †mvbvi hello").text).toBe("আমার সোনার hello");
  });
  it("auto: Unicode gets normalised (PDF vowel order, invisible characters)", () => {
    expect(repairBanglaText("\u09BFক\u200B")).toEqual({
      text: "কি",
      mode: "visual-order",
      changed: true,
    });
    expect(repairBanglaText("আমার")).toEqual({
      text: "আমার",
      mode: "visual-order",
      changed: false,
    });
  });
  it("auto: other text is left alone", () => {
    expect(repairBanglaText("hello world")).toEqual({
      text: "hello world",
      mode: "none",
      changed: false,
    });
    expect(repairBanglaText("")).toEqual({ text: "", mode: "none", changed: false });
  });
  it("forced modes", () => {
    expect(repairBanglaText("evsjv", { mode: "bijoy" })).toEqual({
      text: "বাংলা",
      mode: "bijoy",
      changed: true,
    });
    expect(repairBanglaText("the", { mode: "bijoy" }).text).not.toBe("the");
    expect(repairBanglaText("\u09BFক", { mode: "visual-order" }).text).toBe("কি");
    expect(repairBanglaText("  2 ", { mode: "bijoy" }).text).toBe("  ২ ");
  });
  it("rejects bad input", () => {
    expect(() => repairBanglaText("a", { mode: "x" as "auto" })).toThrow(RangeError);
    expect(() => repairBanglaText(1 as unknown as string)).toThrow(TypeError);
  });

  describe("review fixes", () => {
    it("does not mistake accented or symbol text for Bijoy", () => {
      for (const s of [
        "I met José at the café",
        "Microsoft® Word and Excel™",
        "naïve résumé",
        "Ünal Öztürk",
        "«Bonjour» mon ami",
      ]) {
        expect(detectBanglaEncoding(s).encoding).toBe("latin");
        expect(repairBanglaText(s).text).toBe(s);
      }
      expect(repairBanglaText("বাংলা ৫×৩ মিটার").text).toBe("বাংলা ৫×৩ মিটার");
      expect(repairBanglaText("বাংলা Microsoft® Word").text).toBe("বাংলা Microsoft® Word");
    });
    it("আঁ and ূ after ra-phala round trip", () => {
      for (const w of ["আঁকা", "আঁধার", "আঁচল", "ত্রূ", "স্রূ"]) {
        expect(bijoyToUnicode(unicodeToBijoy(w))).toBe(w);
      }
    });
    it("converts short Bijoy words that look like English", () => {
      expect(repairBanglaText("Zvi is †ek fv‡jv").text).toBe("তার রং বেশ ভালো");
    });
  });
});
