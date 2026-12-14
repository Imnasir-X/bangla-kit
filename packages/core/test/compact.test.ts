import { describe, expect, it } from "vitest";
import { compactNumber } from "../src/index.js";

describe("compactNumber", () => {
  it("uses হাজার, লক্ষ and কোটি", () => {
    expect(compactNumber(999)).toBe("৯৯৯");
    expect(compactNumber(1000)).toBe("১ হাজার");
    expect(compactNumber(50000)).toBe("৫০ হাজার");
    expect(compactNumber(1250000)).toBe("১২.৫ লক্ষ");
    expect(compactNumber(12500000)).toBe("১.৩ কোটি");
    expect(compactNumber(12500000, { fractionDigits: 2 })).toBe("১.২৫ কোটি");
    expect(compactNumber("১,২০,০০,০০০")).toBe("১.২ কোটি");
    expect(compactNumber(123456789012n)).toBe("১২,৩৪৫.৭ কোটি");
    expect(compactNumber(-250000)).toBe("-২.৫ লক্ষ");
  });
  it("moves up a unit when rounding reaches it", () => {
    expect(compactNumber(99999)).toBe("১ লক্ষ");
    expect(compactNumber(99949)).toBe("৯৯.৯ হাজার");
    expect(compactNumber(9999999)).toBe("১ কোটি");
    expect(compactNumber(99999, { fractionDigits: 3 })).toBe("৯৯.৯৯৯ হাজার");
  });
  it("options", () => {
    expect(compactNumber(1250000, { lakh: "লাখ" })).toBe("১২.৫ লাখ");
    expect(compactNumber(1250000, { digits: "en", units: "en" })).toBe("12.5 lakh");
    expect(compactNumber(15000000, { digits: "en", units: "en" })).toBe("1.5 crore");
    expect(compactNumber(1500, { fractionDigits: 0 })).toBe("২ হাজার");
    expect(compactNumber(12.5, { digits: "en" })).toBe("12.5");
    expect(() => compactNumber(1000, { fractionDigits: 7 })).toThrow(RangeError);
    expect(() => compactNumber("abc")).toThrow(TypeError);
  });
});
