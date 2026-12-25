import { describe, expect, it } from "vitest";
import { parseAmount } from "../src/index.js";

describe("parseAmount", () => {
  const v = (s: string) => parseAmount(s).value;
  it("reads digits with Bangla and English units", () => {
    expect(v("১২ লাখ ৫০ হাজার")).toBe("1250000");
    expect(v("১ কোটি ২০ লাখ")).toBe("12000000");
    expect(v("1.5 crore")).toBe("15000000");
    expect(v("2.5 Lakh")).toBe("250000");
    expect(v("২.৫ কোটি টাকা")).toBe("25000000");
    expect(v("৫০ হাজার টাকা মাত্র")).toBe("50000");
    expect(v("Tk 5 lakh")).toBe("500000");
    expect(v("৳১২,৫০,০০০")).toBe("1250000");
    expect(v("12,50,000/-")).toBe("1250000");
    expect(v("৫০হাজার")).toBe("50000");
    expect(v("50k")).toBe("50000");
    expect(v("3 lacs")).toBe("300000");
    expect(v("2 million")).toBe("2000000");
    expect(v("৫ হাজার কোটি")).toBe("50000000000");
    expect(v("1250.50 taka")).toBe("1250.5");
    expect(v("0.75")).toBe("0.75");
    expect(v("lakh")).toBe("100000");
  });
  it("mixes digits and Bangla number words", () => {
    expect(v("১২ লাখ পঞ্চাশ হাজার")).toBe("1250000");
  });
  it("falls back to number words", () => {
    expect(v("বারো লক্ষ পঞ্চাশ হাজার টাকা")).toBe("1250000");
    expect(v("এক হাজার টাকা পঞ্চাশ পয়সা মাত্র")).toBe("1000.50");
  });
  it("negatives", () => {
    expect(v("-5 lakh")).toBe("-500000");
    expect(v("minus 2 crore")).toBe("-20000000");
    expect(v("- 3 হাজার")).toBe("-3000");
  });
  it("number field", () => {
    expect(parseAmount("1.5 crore").number).toBe(15000000);
    expect(parseAmount("99999999999999999999").number).toBeUndefined();
  });
  it("rejects what it cannot read exactly", () => {
    expect(() => parseAmount("৫০ হাজার ২ লাখ")).toThrow(SyntaxError);
    expect(() => parseAmount("5 apples")).toThrow(SyntaxError);
    expect(() => parseAmount("1.2.3")).toThrow(SyntaxError);
    expect(() => parseAmount(5 as unknown as string)).toThrow(TypeError);
  });
});

it("reads সাড়ে and দেড় next to digits", () => {
  expect(parseAmount("সাড়ে ৩ হাজার টাকা").value).toBe("3500");
  expect(parseAmount("দেড় লাখ tk").value).toBe("150000");
  expect(parseAmount("৩ লাখ সাড়ে ৫ হাজার").value).toBe("305500");
  expect(() => parseAmount("দেড় ৫ লাখ")).toThrow(SyntaxError);
});
