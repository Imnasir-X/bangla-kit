import { describe, expect, it } from "vitest";
import { graphemeLength, splitGraphemes, truncateText } from "../src/index.js";
import { mulberry32, randomText } from "./helpers/prng.js";

describe("splitGraphemes", () => {
  it("counts what people see", () => {
    expect(graphemeLength("ক্ষমা")).toBe(2);
    expect("ক্ষমা".length).toBe(5);
    expect(graphemeLength("র্ম")).toBe(1);
    expect(graphemeLength("ক্\u200Cষ")).toBe(2);
    expect(graphemeLength("র‍্যাব")).toBe(2);
    expect(graphemeLength("কৌ")).toBe(1);
    expect(graphemeLength("")).toBe(0);
  });

  it("keeps emoji sequences, flags and combining marks whole", () => {
    expect(graphemeLength("👨‍👩‍👧")).toBe(1);
    expect(graphemeLength("🇧🇩")).toBe(1);
    expect(graphemeLength("🇧🇩🇧🇩")).toBe(2);
    expect(graphemeLength("🇧🇩🇧")).toBe(2);
    expect(graphemeLength("👍🏽")).toBe(1);
    expect(graphemeLength("e\u0301")).toBe(1);
    expect(graphemeLength("❤\uFE0F")).toBe(1);
    expect(graphemeLength("\r\n")).toBe(1);
    expect(graphemeLength("\n\r")).toBe(2);
    expect(graphemeLength("🏴\u{E0067}\u{E0062}\u{E007F}")).toBe(1);
    expect(graphemeLength("a\u200D")).toBe(1);
    expect(graphemeLength("\u200Da")).toBe(2);
  });

  it("attaches stray vowel signs to the previous character", () => {
    expect(splitGraphemes("aা")).toEqual(["aা"]);
  });

  it("joining the result always gives back the input", () => {
    const rand = mulberry32(11);
    for (let i = 0; i < 500; i++) {
      const s = randomText(rand, 8);
      expect(splitGraphemes(s).join("")).toBe(s);
    }
  });

  it("agrees with Intl.Segmenter for plain Bangla words when it supports conjuncts", () => {
    const seg = new Intl.Segmenter("bn", { granularity: "grapheme" });
    const conjunctsOk = [...seg.segment("ক্ষ")].length === 1;
    for (const w of ["ক্ষমা", "বাংলাদেশ", "স্বাধীনতা", "কৌ", "আঁ"]) {
      if (conjunctsOk) expect(splitGraphemes(w)).toEqual([...seg.segment(w)].map((x) => x.segment));
    }
  });

  it("throws on non-strings", () => {
    expect(() => splitGraphemes(5 as unknown as string)).toThrow(TypeError);
  });
});

describe("truncateText", () => {
  it("never cuts inside a conjunct or emoji", () => {
    expect(truncateText("ক্ষমাপ্রার্থী", 4)).toBe("ক্ষমাপ্রার্থী");
    expect(truncateText("ক্ষমাপ্রার্থী", 3)).toBe("ক্ষমা…");
    expect(truncateText("hello world", 8)).toBe("hello w…");
    expect(truncateText("👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧", 2, { ellipsis: "" })).toBe("👨‍👩‍👧👨‍👩‍👧");
  });
  it("trims spaces before the ellipsis and handles long ellipses", () => {
    expect(truncateText("ab cd", 4)).toBe("ab…");
    expect(truncateText("abcdef", 2, { ellipsis: "..." })).toBe("ab");
  });
  it("validates arguments", () => {
    expect(() => truncateText("a", 0)).toThrow(RangeError);
    expect(() => truncateText("a", 1.5)).toThrow(RangeError);
    expect(() => truncateText(1 as unknown as string, 3)).toThrow(TypeError);
  });
});
