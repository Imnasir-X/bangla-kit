import { describe, expect, it } from "vitest";
import { verifyAmount } from "../src/index.js";

describe("verifyAmount", () => {
  it.each<[string, string, string]>([
    ["৳1,250.50", "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র", "1250.50"],
    ["1250.50", "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা", "1250.50"],
    ["Tk 100", "এক শত টাকা মাত্র", "100.00"],
    ["BDT 100.00", "একশো টাকা মাত্র", "100.00"],
    ["৳ 1,25,000", "এক লক্ষ পঁচিশ হাজার টাকা মাত্র", "125000.00"],
    ["125000", "এক লাখ পঁচিশ হাজার টাকা", "125000.00"],
    ["1000/=", "এক হাজার টাকা", "1000.00"],
    ["1000/-", "এক হাজার টাকা", "1000.00"],
    ["0.05", "পাঁচ পয়সা মাত্র", "0.05"],
    ["0", "শূন্য টাকা মাত্র", "0.00"],
    ["-12.34", "ঋণাত্মক বারো টাকা চৌত্রিশ পয়সা মাত্র", "-12.34"],
    ["-৳ 12", "ঋণাত্মক বারো টাকা", "-12.00"],
    ["৳-12/-", "ঋণাত্মক বারো টাকা", "-12.00"],
    ["৫০০.২৫", "পাঁচ শত টাকা পঁচিশ পয়সা মাত্র", "500.25"],
    ["1234.56", "এক হাজার দুই শত চৌত্রিশ টাকা ছাপ্পান্ন পয়সা মাত্র", "1234.56"],
    ["9.99", "নয় টাকা নিরানব্বই পয়সা", "9.99"],
    ["10.00", "দশ টাকা", "10.00"],
    ["250000", "দুই লক্ষ পঞ্চাশ হাজার টাকা", "250000.00"],
  ])("matches %s with %s", (figure, words, value) => {
    const result = verifyAmount(figure, words);
    expect(result.status).toBe("match");
    expect(result.figureValue).toBe(value);
    expect(result.wordsValue).toBe(value);
    expect(result.expectedWords).toBeTruthy();
  });

  it("matches a string figure with a space and a Bangla digit mix", () => {
    expect(verifyAmount(" ৳ ১,২৫০.৫০ ", "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা").status).toBe(
      "match",
    );
  });

  it.each<[string, string, string, string]>([
    ["1250.50", "এক হাজার দুই শত পঞ্চাশ টাকা চল্লিশ পয়সা মাত্র", "1250.50", "1250.40"],
    ["1250", "এক হাজার দুই শত ষাট টাকা মাত্র", "1250.00", "1260.00"],
    ["51200", "পাঁচ লক্ষ বারো হাজার টাকা", "51200.00", "512000.00"],
    ["0.50", "পঞ্চাশ টাকা মাত্র", "0.50", "50.00"],
    ["100", "নিরানব্বই টাকা মাত্র", "100.00", "99.00"],
    ["-12.34", "বারো টাকা চৌত্রিশ পয়সা মাত্র", "-12.34", "12.34"],
  ])("mismatches %s against %s", (figure, words, figureValue, wordsValue) => {
    const result = verifyAmount(figure, words);
    expect(result.status).toBe("mismatch");
    expect(result.figureValue).toBe(figureValue);
    expect(result.wordsValue).toBe(wordsValue);
    expect(result.expectedWords).toBeTruthy();
    expect(result.reason).toContain("words say");
  });

  it("suggests the expected words for a mismatch", () => {
    expect(verifyAmount("1250.50", "পঞ্চাশ টাকা মাত্র").expectedWords).toBe(
      "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র",
    );
  });

  it.each<[string, string]>([
    ["12.345", "বারো টাকা"],
    ["12.005", "বারো টাকা"],
    ["abc", "বারো টাকা"],
    ["", "বারো টাকা"],
    ["1,2,3", "বারো টাকা"],
    ["1 BDT 2", "বারো টাকা"],
    ["1৳2", "বারো টাকা"],
    ["1/-2", "বারো টাকা"],
    ["12 34", "এক হাজার দুই শত চৌত্রিশ টাকা"],
    ["1,23,45", "বারো টাকা"],
    ["৳", "বারো টাকা"],
    ["১২৩.৪৫৬", "এক শত তেইশ টাকা"],
    ["1250", ""],
    ["1250", "আপেল"],
    ["1250", "এক টাকা দুই টাকা"],
    ["1250", "এক শত পয়সা"],
    ["1250", "পঞ্চাশ পয়সা এক"],
    ["1250", "এক দশমিক পাঁচ টাকা পঞ্চাশ পয়সা"],
  ])("marks %s / %s unreadable", (figure, words) => {
    const result = verifyAmount(figure, words);
    expect(result.status).toBe("unreadable");
    expect(result.reason).toBeTruthy();
  });

  it("names the word that failed", () => {
    const result = verifyAmount("1250", "এক হাজার আপেল টাকা");
    expect(result.status).toBe("unreadable");
    expect(result.reason).toContain("আপেল");
  });

  it("never throws, even for non-strings", () => {
    const result = verifyAmount(undefined as unknown as string, null as unknown as string);
    expect(result.status).toBe("unreadable");
    const noText = Object.create(null) as unknown as string; // String() throws on this
    expect(verifyAmount(noText, "এক টাকা").status).toBe("unreadable");
  });
});
