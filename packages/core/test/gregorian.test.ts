import { describe, expect, it } from "vitest";
import { fromBanglaDate, toBanglaDate, formatGregorianDate } from "../src/index.js";

describe("fromBanglaDate", () => {
  it("converts known dates", () => {
    expect(fromBanglaDate("২২ কার্তিক ১৪৩৩").iso).toBe("2026-11-07");
    expect(fromBanglaDate({ year: 1433, month: 1, day: 1 }).iso).toBe("2026-04-14");
    expect(fromBanglaDate("৮ ফাল্গুন ১৪৩২").iso).toBe("2026-02-21");
    expect(fromBanglaDate("১ পৌষ ১৪৩৩ বঙ্গাব্দ").iso).toBe("2026-12-16");
    expect(fromBanglaDate("1 বৈশাখ 1433")).toEqual({
      year: 2026,
      month: 4,
      day: 14,
      iso: "2026-04-14",
      weekday: "মঙ্গলবার",
      formatted: "১৪ এপ্রিল ২০২৬",
    });
  });
  it("accepts common month misspellings", () => {
    expect(fromBanglaDate("১ অগ্রহায়ন ১৪৩৩").iso).toBe(fromBanglaDate("১ অগ্রহায়ণ ১৪৩৩").iso);
    expect(fromBanglaDate("১ জৈষ্ঠ ১৪৩৩").iso).toBe("2026-05-15");
  });
  it("is the exact inverse of toBanglaDate for every day 1950-2100", () => {
    const start = Date.UTC(1950, 0, 1);
    const end = Date.UTC(2100, 11, 31);
    for (let t = start; t <= end; t += 86_400_000) {
      const iso = new Date(t).toISOString().slice(0, 10);
      const b = toBanglaDate(iso);
      expect(fromBanglaDate({ year: b.year, month: b.month, day: b.day }).iso).toBe(iso);
    }
  });
  it("handles ফাল্গুন in leap and common years", () => {
    // ফাল্গুন 1430 contains 29 Feb 2024, so it has 30 days.
    expect(fromBanglaDate({ year: 1430, month: 11, day: 30 }).iso).toBe("2024-03-14");
    expect(() => fromBanglaDate({ year: 1431, month: 11, day: 30 })).toThrow(RangeError);
  });
  it("rejects bad input", () => {
    expect(() => fromBanglaDate("৩২ বৈশাখ ১৪৩৩")).toThrow(RangeError);
    expect(() => fromBanglaDate("০ বৈশাখ ১৪৩৩")).toThrow(RangeError);
    expect(() => fromBanglaDate({ year: 1433, month: 13, day: 1 })).toThrow(RangeError);
    expect(() => fromBanglaDate({ year: 1433, month: 1.5, day: 1 })).toThrow(TypeError);
    expect(() => fromBanglaDate("২২ নভেম্বর ১৪৩৩")).toThrow(TypeError);
    expect(() => fromBanglaDate("কার্তিক ১৪৩৩")).toThrow(TypeError);
    expect(() => fromBanglaDate("২২ কার্তিক")).toThrow(TypeError);
    expect(() => fromBanglaDate(5 as unknown as string)).toThrow(TypeError);
  });
});

describe("formatGregorianDate", () => {
  it("writes dates in Bangla", () => {
    expect(formatGregorianDate("2026-12-16")).toBe("১৬ ডিসেম্বর ২০২৬");
    expect(formatGregorianDate("2026-12-16", { weekday: true })).toBe("বুধবার, ১৬ ডিসেম্বর ২০২৬");
    expect(formatGregorianDate("2026-02-21", { digits: "en" })).toBe("21 ফেব্রুয়ারি 2026");
    expect(formatGregorianDate({ year: 2026, month: 8, day: 5 })).toBe("৫ আগস্ট ২০২৬");
  });
  it("reads instants in Bangladesh time by default", () => {
    // 20:00 UTC on 15 Dec is 02:00 on 16 Dec in Dhaka.
    expect(formatGregorianDate("2026-12-15T20:00:00Z")).toBe("১৬ ডিসেম্বর ২০২৬");
    expect(formatGregorianDate("2026-12-15T20:00:00Z", { utcOffsetHours: 0 })).toBe(
      "১৫ ডিসেম্বর ২০২৬",
    );
    expect(typeof formatGregorianDate()).toBe("string");
  });
});
