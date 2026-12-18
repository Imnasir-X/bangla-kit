import { describe, expect, it } from "vitest";
import {
  parsePhone,
  isValidPhone,
  normalizePhone,
  formatPhone,
  OPERATOR_PREFIXES,
} from "../src/index.js";

describe("phone", () => {
  it("accepts every common way of writing the same number", () => {
    for (const s of [
      "01712345678",
      "01712-345678",
      "017 1234 5678",
      "+8801712345678",
      "+880 1712-345678",
      "+880 (17) 1234-5678",
      "8801712345678",
      "008801712345678",
      "1712345678",
      "০১৭১২৩৪৫৬৭৮",
      "+৮৮০ ১৭১২-৩৪৫৬৭৮",
      "  01712.345.678 ",
    ]) {
      expect(normalizePhone(s), s).toBe("+8801712345678");
    }
  });

  it("detects the operator from the prefix", () => {
    const cases: [string, string][] = [
      ["01312345678", "Grameenphone"],
      ["01412345678", "Banglalink"],
      ["01512345678", "Teletalk"],
      ["01612345678", "Airtel"],
      ["01712345678", "Grameenphone"],
      ["01812345678", "Robi"],
      ["01912345678", "Banglalink"],
    ];
    for (const [n, op] of cases) expect(parsePhone(n).operator).toBe(op);
    expect(Object.keys(OPERATOR_PREFIXES)).toHaveLength(7);
  });

  it("returns all fields", () => {
    expect(parsePhone("01812-345678")).toEqual({
      national: "01812345678",
      e164: "+8801812345678",
      prefix: "018",
      operator: "Robi",
    });
  });

  it("rejects numbers that are not Bangladeshi mobiles", () => {
    for (const s of [
      "",
      "0171234567", // 10 digits
      "017123456789", // 12 digits
      "01212345678", // unassigned prefix
      "01112345678", // old Citycell, closed
      "02912345678", // landline
      "+9101712345678",
      "880171234567",
      "abc01712345678",
      "01712345678x",
    ]) {
      expect(isValidPhone(s), s).toBe(false);
      expect(() => parsePhone(s), s).toThrow(TypeError);
    }
    expect(isValidPhone(1712345678)).toBe(false);
    expect(isValidPhone(null)).toBe(false);
    expect(() => parsePhone(1712345678 as unknown as string)).toThrow(TypeError);
  });

  it("formats for display", () => {
    expect(formatPhone("+8801712345678")).toBe("01712-345678");
    expect(formatPhone("01712345678", { style: "international" })).toBe("+880 1712-345678");
    expect(formatPhone("01712345678", { style: "e164" })).toBe("+8801712345678");
    expect(formatPhone("01712345678", { digits: "bn" })).toBe("০১৭১২-৩৪৫৬৭৮");
    expect(() => formatPhone("01712345678", { style: "x" as "e164" })).toThrow(RangeError);
  });
});
