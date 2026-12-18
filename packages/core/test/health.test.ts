import { describe, expect, it } from "vitest";
import { checkBangla, normalizeBangla } from "../src/index.js";
import { mulberry32, randomJunkText, randomText } from "./helpers/prng.js";

const codes = (s: string) => checkBangla(s).issues.map((i) => i.code);
const one = (s: string, code: string) => checkBangla(s).issues.find((i) => i.code === code);

describe("checkBangla: one case per issue code", () => {
  it("clean text is ok", () => {
    const r = checkBangla("আমার সোনার বাংলা, ১২৩ ok!");
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.stats).toMatchObject({ banglaLetters: 8, latinLetters: 2, bnDigits: 3, enDigits: 0 });
    expect(checkBangla("")).toMatchObject({ ok: true, issues: [] });
  });

  it("NOT_NFC is info and does not make the report not ok", () => {
    const r = checkBangla("\u0995\u09C7\u09BE");
    expect(r.issues).toEqual([
      expect.objectContaining({ code: "NOT_NFC", severity: "info", index: 0, length: 0 }),
    ]);
    expect(r.ok).toBe(true);
  });

  it("INVISIBLE_CHAR, BIDI_CONTROL, NBSP with exact positions", () => {
    const i = one("বা\u200Bংলা", "INVISIBLE_CHAR");
    expect(i).toMatchObject({ index: 2, length: 1, severity: "warning", fix: "", text: "\u200B" });
    expect(i?.message).toContain("U+200B");
    expect(one("ক\u202Eখ", "BIDI_CONTROL")).toMatchObject({ index: 1, fix: "" });
    expect(one("ক\u00A0খ", "NBSP")).toMatchObject({ severity: "info", fix: " " });
    expect(one("ক\uFEFFখ\u00ADগ", "INVISIBLE_CHAR")?.index).toBe(1);
  });

  it("MISPLACED_JOINER is only reported next to Bangla", () => {
    expect(one("কা\u200Dখ", "MISPLACED_JOINER")).toMatchObject({ index: 2, fix: "" });
    expect(one("ক\u200C", "MISPLACED_JOINER")).toBeDefined();
    expect(codes("র\u200D্যা")).toEqual([]);
    expect(codes("ক্\u200Cষ")).toEqual([]);
    expect(codes("ক্\u200Dষ")).toEqual([]);
    expect(codes("👨\u200D👩")).toEqual([]);
    expect(codes("a\u200Db")).toEqual([]);
  });

  it("VISUAL_ORDER moves the vowel sign after its consonants", () => {
    expect(one("ি" + "ক", "VISUAL_ORDER")).toMatchObject({ index: 0, length: 2, fix: "কি" });
    expect(one("ে" + "ক্ষ", "VISUAL_ORDER")?.fix).toBe("ক্ষে");
    expect(one("ৈ" + "ড\u09BC", "VISUAL_ORDER")?.fix).toBe("ড\u09BCৈ");
    expect(one("ে" + "ক" + "া", "VISUAL_ORDER")).toMatchObject({ length: 3, fix: "কো" });
    expect(one("ে" + "ক" + "ৗ", "VISUAL_ORDER")).toMatchObject({ length: 3, fix: "কৌ" });
    expect(one("a ি" + "ক", "VISUAL_ORDER")).toBeDefined();
    expect(codes("কি")).toEqual([]);
  });

  it("DOUBLE_SIGN", () => {
    expect(one("কাা", "DOUBLE_SIGN")).toMatchObject({
      index: 1,
      length: 2,
      fix: "া",
      severity: "error",
    });
    expect(one("কিী", "DOUBLE_SIGN")?.fix).toBeUndefined();
    expect(one("কঁঁ", "DOUBLE_SIGN")?.fix).toBe("ঁ");
    expect(codes("কো")).toEqual(["NOT_NFC"]);
    expect(codes("কৌ")).toEqual(["NOT_NFC"]);
  });

  it("DOUBLE_HASANTA", () => {
    expect(one("ক্্ষ", "DOUBLE_HASANTA")).toMatchObject({ index: 1, length: 2, fix: "্" });
  });

  it("DANGLING_SIGN", () => {
    expect(one("া", "DANGLING_SIGN")).toMatchObject({ severity: "error", index: 0 });
    expect(one("a্", "DANGLING_SIGN")).toBeDefined();
    expect(one("আা", "DANGLING_SIGN")).toBeDefined();
    expect(one("১ঁ", "DANGLING_SIGN")).toBeDefined();
    expect(one("\u09BC", "DANGLING_SIGN")).toBeDefined();
    expect(one("কা্", "DANGLING_SIGN")).toBeDefined();
    expect(codes("আঁ")).toEqual([]);
    expect(codes("কাঁ")).toEqual([]);
  });

  it("sees through invisible characters when judging neighbours", () => {
    expect(codes("ক\u200Bা")).toEqual(["INVISIBLE_CHAR"]);
  });

  it("ORPHAN_NUKTA", () => {
    expect(one("ক\u09BC", "ORPHAN_NUKTA")).toMatchObject({ index: 1, severity: "error" });
    expect(codes("ড\u09BC")).toEqual([]);
    expect(codes("য\u09BC")).toEqual([]);
  });

  it("MIXED_NUKTA only when both forms appear", () => {
    expect(one("\u09DC ড\u09BC", "MIXED_NUKTA")).toMatchObject({ index: 0, fix: "ড\u09BC" });
    expect(codes("\u09DF")).toEqual(["NOT_NFC"]);
    expect(one("\u09DD ঢ\u09BC", "MIXED_NUKTA")?.fix).toBe("ঢ\u09BC");
  });

  it("LEGACY_KHANDA_TA and FINAL_TA_HASANTA", () => {
    expect(one("হঠাত্\u200D", "LEGACY_KHANDA_TA")).toMatchObject({ index: 3, length: 3, fix: "ৎ" });
    expect(one("উত্\u200Dস", "LEGACY_KHANDA_TA")).toMatchObject({ fix: "ৎ" }); // before a consonant too (উৎস)
    expect(one("হঠাত্", "FINAL_TA_HASANTA")).toMatchObject({ severity: "info", fix: "ৎ" });
    expect(one("হঠাত্ আসে", "FINAL_TA_HASANTA")).toBeDefined();
    expect(codes("সত্য")).toEqual([]);
  });

  it("REPH_ON_YA only at the start of a word", () => {
    expect(one("র্যাব", "REPH_ON_YA")).toMatchObject({ index: 0, length: 3, fix: "র\u200D্য" });
    expect(one("এই র্যাব", "REPH_ON_YA")?.index).toBe(3);
    expect(codes("কার্য")).toEqual([]);
    expect(codes("র\u200D্যাব")).toEqual([]);
  });

  it("MIXED_DIGITS", () => {
    expect(one("১2৩", "MIXED_DIGITS")).toMatchObject({ index: 0, length: 3 });
    expect(one("৳১,২3.50", "MIXED_DIGITS")?.length).toBe(7);
    expect(codes("123 ১২৩")).toEqual([]);
  });

  it("CONFUSABLE", () => {
    expect(one("আমি যাই\u09F7", "CONFUSABLE")?.fix).toBe("।");
    expect(one("আমি যাই |", "CONFUSABLE")).toMatchObject({ index: 8, fix: "।" });
    expect(codes("a | b")).toEqual([]);
    expect(one("১o২", "CONFUSABLE")?.fix).toBe("০");
    expect(one("১O২", "CONFUSABLE")?.fix).toBe("০");
    expect(codes("১o")).toEqual([]);
    expect(one("কৰ", "CONFUSABLE")).toMatchObject({ severity: "info" });
    expect(codes("a\u09F0b")).toEqual([]);
  });

  it("when two rules hit the same characters, the earlier rule wins", () => {
    // The ZWSP is reported once, and the sign after it is not also called dangling.
    expect(codes("a\u200B\u09BE")).toEqual(["INVISIBLE_CHAR", "DANGLING_SIGN"]);
  });

  it("issues are sorted by position and ok is false for warnings and errors", () => {
    const r = checkBangla("ক\u200B কা\u200Dখ");
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.index)).toEqual([1, 5]);
  });

  it("throws on non-strings", () => {
    expect(() => checkBangla(1 as unknown as string)).toThrow(TypeError);
    expect(() => normalizeBangla(1 as unknown as string)).toThrow(TypeError);
  });
});

describe("normalizeBangla", () => {
  it("repairs the demo from the docs", () => {
    expect(normalizeBangla("র্যাব\u200B বাড়ি")).toBe("র\u200D্যাব বাড়ি");
  });

  it("repairs PDF visual order", () => {
    expect(normalizeBangla("ে" + "ক" + "া ি" + "র")).toBe("কো রি");
    expect(normalizeBangla("ি" + "ক", { visualOrder: false })).toBe("ি" + "ক");
  });

  it("fixes doubled signs, hasanta, joiners, pipes and look-alikes", () => {
    expect(normalizeBangla("কাা ক্্ষ কা\u200D আমি যাই |")).toBe("কা ক্ষ কা আমি যাই ।");
    expect(normalizeBangla("১o২\u09F7")).toBe("১০২।");
  });

  it("writes ৎ properly", () => {
    expect(normalizeBangla("হঠাত্\u200D")).toBe("হঠাৎ");
    expect(normalizeBangla("হঠাত্")).toBe("হঠাত্");
    expect(normalizeBangla("হঠাত্", { khandaTa: "fix-all" })).toBe("হঠাৎ");
  });

  it("nukta forms", () => {
    expect(normalizeBangla("\u09DC \u09DD \u09DF")).toBe("ড\u09BC ঢ\u09BC য\u09BC");
    expect(normalizeBangla("ড\u09BC ঢ\u09BC য\u09BC", { nukta: "precomposed" })).toBe(
      "\u09DC \u09DD \u09DF",
    );
  });

  it("digits", () => {
    expect(normalizeBangla("১2৩", { digits: "bn" })).toBe("১২৩");
    expect(normalizeBangla("১2৩", { digits: "en" })).toBe("123");
    expect(normalizeBangla("১2৩")).toBe("১2৩");
  });

  it("leaves emoji sequences and other scripts alone", () => {
    expect(normalizeBangla("👨\u200D👩 hello")).toBe("👨\u200D👩 hello");
  });

  it("rejects unknown options", () => {
    expect(() => normalizeBangla("ক", { khandaTa: "x" as "fix-all" })).toThrow(RangeError);
    expect(() => normalizeBangla("ক", { nukta: "x" as "nfc" })).toThrow(RangeError);
    expect(() => normalizeBangla("ক", { digits: "x" as "bn" })).toThrow(RangeError);
  });

  it("is idempotent, and leaves nothing fixable, on 2,000 seeded junk strings", () => {
    const rand = mulberry32(2024);
    for (let i = 0; i < 2000; i++) {
      const s = randomJunkText(rand, 4);
      const n = normalizeBangla(s);
      expect(normalizeBangla(n), JSON.stringify(s)).toBe(n);
      const left = checkBangla(n).issues.filter(
        (x) => x.fix !== undefined && x.code !== "FINAL_TA_HASANTA",
      );
      expect(left, JSON.stringify(s)).toEqual([]);
    }
  });

  it("only applies NFC when the check finds nothing fixable (500 seeded strings)", () => {
    const rand = mulberry32(99);
    let untouched = 0;
    for (let i = 0; i < 500; i++) {
      const s = randomText(rand, 6);
      if (checkBangla(s).issues.some((x) => x.fix !== undefined && x.code !== "FINAL_TA_HASANTA"))
        continue;
      untouched++;
      expect(normalizeBangla(s)).toBe(s.normalize("NFC"));
    }
    expect(untouched).toBeGreaterThan(300);
  });

  describe("review fixes", () => {
    it("leaves a pipe inside a line of Bangla alone but fixes one at the end of a line", () => {
      expect(normalizeBangla("সংখ্যা | মান")).toBe("সংখ্যা | মান");
      expect(normalizeBangla("আমি যাই |\nসে আসে |")).toBe("আমি যাই ।\nসে আসে ।");
    });
    it("fixes the legacy khanda-ta before a consonant", () => {
      expect(normalizeBangla("উত্\u200Dস")).toBe("উৎস");
    });
  });
});
