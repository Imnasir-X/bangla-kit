import { describe, expect, it } from "vitest";
import {
  parseNid,
  isValidNid,
  isValidTin,
  isValidBin,
  isValidPostcode,
  isValidWalletNumber,
  normalizeWalletNumber,
} from "../src/index.js";

describe("NID", () => {
  it("reads the three formats", () => {
    expect(parseNid("1234567890")).toEqual({ digits: "1234567890", kind: "smart" });
    expect(parseNid("1234 567 890")?.kind).toBe("smart");
    expect(parseNid("১২৩৪৫৬৭৮৯০")?.digits).toBe("1234567890");
    expect(parseNid("2691234567890")).toEqual({ digits: "2691234567890", kind: "old" });
    expect(parseNid("19902691234567890")).toEqual({
      digits: "19902691234567890",
      kind: "old-with-year",
      birthYear: 1990,
    });
    expect(parseNid(1234567890)?.kind).toBe("smart");
  });
  it("rejects wrong lengths, letters and impossible birth years", () => {
    for (const s of [
      "",
      "123456789",
      "12345678901",
      "12345678901234",
      "12345abcde",
      "18902691234567890",
      "30002691234567890",
    ]) {
      expect(isValidNid(s), s).toBe(false);
    }
    expect(isValidNid(null)).toBe(false);
    expect(isValidNid({})).toBe(false);
  });
});

describe("TIN, BIN, postcode", () => {
  it("TIN is 12 digits", () => {
    expect(isValidTin("123456789012")).toBe(true);
    expect(isValidTin("1234-5678-9012")).toBe(true);
    expect(isValidTin("১২৩৪৫৬৭৮৯০১২")).toBe(true);
    expect(isValidTin("12345678901")).toBe(false);
    expect(isValidTin(undefined)).toBe(false);
  });
  it("BIN is 9 digits", () => {
    expect(isValidBin("000123456")).toBe(true);
    expect(isValidBin("00012345")).toBe(false);
    expect(isValidBin("0001234567")).toBe(false);
  });
  it("postcode is 4 digits not starting with 0", () => {
    expect(isValidPostcode("1000")).toBe(true);
    expect(isValidPostcode("১২০৯")).toBe(true);
    expect(isValidPostcode(4000)).toBe(true);
    expect(isValidPostcode("0123")).toBe(false);
    expect(isValidPostcode("12345")).toBe(false);
    expect(isValidPostcode("12a4")).toBe(false);
  });
});

describe("mobile wallets", () => {
  it("bKash, Nagad and Upay use the mobile number", () => {
    for (const p of ["bkash", "nagad", "upay"] as const) {
      expect(isValidWalletNumber("01712-345678", p)).toBe(true);
      expect(isValidWalletNumber("01212345678", p)).toBe(false);
      expect(normalizeWalletNumber("+8801712345678", p)).toBe("01712345678");
    }
  });
  it("Rocket is the mobile number plus one digit", () => {
    expect(isValidWalletNumber("017123456785", "rocket")).toBe(true);
    expect(isValidWalletNumber("01712-345678-5", "rocket")).toBe(true);
    expect(normalizeWalletNumber("01712-345678-5", "rocket")).toBe("017123456785");
    expect(isValidWalletNumber("01712345678", "rocket")).toBe(false);
    expect(isValidWalletNumber("012123456785", "rocket")).toBe(false);
    expect(isValidWalletNumber(null, "rocket")).toBe(false);
  });
  it("throws on bad input", () => {
    expect(() => normalizeWalletNumber("123", "bkash")).toThrow(TypeError);
    expect(() => isValidWalletNumber("01712345678", "paypal" as "bkash")).toThrow(RangeError);
  });
});
