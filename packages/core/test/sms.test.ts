import { describe, expect, it } from "vitest";
import { GSM7_BASIC, GSM7_EXTENDED, smsInfo } from "../src/index.js";
import { mulberry32, pick } from "./helpers/prng.js";

const k = (n: number) => "ক".repeat(n);
const a = (n: number) => "a".repeat(n);

describe("GSM-7 tables", () => {
  it("has 127 basic characters and 10 extension characters, no duplicates", () => {
    expect([...GSM7_BASIC]).toHaveLength(127);
    expect(new Set(GSM7_BASIC).size).toBe(127);
    expect([...GSM7_EXTENDED]).toHaveLength(10);
    expect([...GSM7_EXTENDED].some((c) => GSM7_BASIC.includes(c))).toBe(false);
  });
});

describe("smsInfo", () => {
  it("empty text is zero segments", () => {
    expect(smsInfo("")).toMatchObject({ segments: 0, units: 0, remaining: 160, encoding: "GSM-7" });
  });
  it("GSM-7 limits: 160 single, 153 per part", () => {
    expect(smsInfo(a(160))).toMatchObject({ segments: 1, remaining: 0, perSegment: 160 });
    expect(smsInfo(a(161))).toMatchObject({ segments: 2, perSegment: 153, remaining: 145 });
    expect(smsInfo(a(306))).toMatchObject({ segments: 2, remaining: 0 });
    expect(smsInfo(a(307)).segments).toBe(3);
  });
  it("Bangla is UCS-2: 70 single, 67 per part", () => {
    expect(smsInfo(k(70))).toMatchObject({ encoding: "UCS-2", segments: 1, remaining: 0 });
    expect(smsInfo(k(71))).toMatchObject({ segments: 2, perSegment: 67, remaining: 63 });
    expect(smsInfo("আপ 12").nonGsmChars).toEqual(["আ", "প"]);
  });
  it("extension characters cost two septets and are never split", () => {
    expect(smsInfo("€")).toMatchObject({ units: 2, characters: 1, encoding: "GSM-7" });
    // 155 septets still fit in one SMS (limit 160), so nothing is split yet.
    expect(smsInfo(a(153) + "€")).toMatchObject({ segments: 1, units: 155, remaining: 5 });
    expect(smsInfo(a(153) + "€" + a(10), { parts: true }).parts).toEqual([a(153), "€" + a(10)]);
    expect(smsInfo(a(152) + "€" + a(9), { parts: true }).parts).toEqual([a(152), "€" + a(9)]);
    expect(smsInfo(a(79) + "€").units).toBe(81);
  });
  it("emoji count as two UTF-16 units and stay whole", () => {
    expect(smsInfo("😀")).toMatchObject({ encoding: "UCS-2", units: 2, characters: 1 });
    expect(smsInfo(k(66) + "😀")).toMatchObject({ units: 68, segments: 1 });
    const r = smsInfo(k(66) + "😀" + k(5), { parts: true });
    expect(r.units).toBe(73);
    expect(r.parts).toEqual([k(66), "😀" + k(5)]);
    expect(smsInfo("\ud83d").units).toBe(1);
  });
  it("one non-GSM character switches the whole message to UCS-2", () => {
    expect(smsInfo("Tk 500 ৳")).toMatchObject({ encoding: "UCS-2", nonGsmChars: ["৳"] });
    expect(smsInfo("Price: “50”").nonGsmChars).toEqual(["“", "”"]);
    expect(smsInfo("Your OTP is 1234").encoding).toBe("GSM-7");
    expect(smsInfo("Your OTP is 1234 ✅").encoding).toBe("UCS-2");
    expect(smsInfo("a\r\nb").units).toBe(4);
  });
  it("can force an encoding", () => {
    expect(smsInfo("hello", { encoding: "ucs2" })).toMatchObject({
      encoding: "UCS-2",
      nonGsmChars: [],
    });
    expect(smsInfo("hello", { encoding: "gsm7" }).encoding).toBe("GSM-7");
    expect(() => smsInfo("আ", { encoding: "gsm7" })).toThrow(RangeError);
    expect(() => smsInfo("a", { encoding: "x" as "auto" })).toThrow(RangeError);
  });
  it("cost uses exact arithmetic", () => {
    expect(smsInfo(k(150), { costPerSegment: "0.25", recipients: 1000 }).cost).toBe("750.00");
    expect(smsInfo("hi", { costPerSegment: "0.125" }).cost).toBe("0.13");
    expect(smsInfo("", { costPerSegment: 1 }).cost).toBe("0.00");
    expect(smsInfo("hi").cost).toBeUndefined();
    expect(() => smsInfo("hi", { recipients: 0 })).toThrow(RangeError);
    expect(() => smsInfo("hi", { recipients: 1.5 })).toThrow(RangeError);
  });
  it("gateway limits can be overridden", () => {
    expect(smsInfo(k(64), { limits: { "UCS-2": { single: 63, multi: 60 } } })).toMatchObject({
      segments: 2,
      perSegment: 60,
    });
    expect(smsInfo(k(64), { limits: { "GSM-7": { single: 1, multi: 2 } } }).segments).toBe(1);
    expect(() => smsInfo("a", { limits: { "GSM-7": { single: 0, multi: 2 } } })).toThrow(
      RangeError,
    );
    expect(() => smsInfo("a", { limits: { "GSM-7": { single: 10, multi: 1 } } })).toThrow(
      RangeError,
    );
    expect(() => smsInfo(1 as unknown as string)).toThrow(TypeError);
  });
  it("parts rejoin to the text and respect the limits (500 seeded messages)", () => {
    const rand = mulberry32(3);
    const pool = [..."abc €{ক খ গ😀৳\n"];
    for (let i = 0; i < 500; i++) {
      let text = "";
      for (let n = Math.floor(rand() * 400); n > 0; n--) text += pick(rand, pool);
      const r = smsInfo(text, { parts: true });
      expect(r.parts?.join("")).toBe(text);
      expect(r.segments).toBe(r.parts?.length);
      if (r.segments > 1) {
        for (const p of r.parts ?? []) {
          const w = smsInfo(p, { encoding: r.encoding === "GSM-7" ? "gsm7" : "ucs2" });
          expect(w.units).toBeLessThanOrEqual(r.perSegment);
        }
      }
      expect(r.remaining).toBeGreaterThanOrEqual(0);
    }
  });
});
