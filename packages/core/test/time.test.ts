import { describe, expect, it } from "vitest";
import { timeOfDay, formatTime, relativeTime } from "../src/index.js";

describe("timeOfDay", () => {
  it("covers every hour", () => {
    const got = Array.from({ length: 24 }, (_, h) => timeOfDay(h));
    expect(got).toEqual([
      ...Array(4).fill("রাত"),
      ...Array(2).fill("ভোর"),
      ...Array(6).fill("সকাল"),
      ...Array(3).fill("দুপুর"),
      ...Array(3).fill("বিকাল"),
      ...Array(2).fill("সন্ধ্যা"),
      ...Array(4).fill("রাত"),
    ]);
    expect(() => timeOfDay(24)).toThrow(RangeError);
    expect(() => timeOfDay(1.5)).toThrow(RangeError);
  });
});

describe("formatTime", () => {
  it("formats HH:MM", () => {
    expect(formatTime("16:30")).toBe("বিকাল ৪:৩০");
    expect(formatTime("00:05")).toBe("রাত ১২:০৫");
    expect(formatTime("12:00")).toBe("দুপুর ১২:০০");
    expect(formatTime("5:15")).toBe("ভোর ৫:১৫");
    expect(formatTime("07:00", { style: "words" })).toBe("সকাল ৭টা");
    expect(formatTime("19:45", { style: "words" })).toBe("সন্ধ্যা ৭টা ৪৫ মিনিট");
    expect(formatTime("21:10", { digits: "en" })).toBe("রাত 9:10");
  });
  it("reads instants in Bangladesh time", () => {
    expect(formatTime("2026-12-14T10:30:00Z")).toBe("বিকাল ৪:৩০");
    expect(formatTime(new Date("2026-12-14T10:30:00Z"), { utcOffsetHours: 0 })).toBe("সকাল ১০:৩০");
    expect(formatTime({ year: 2026, month: 1, day: 1, hour: 6, minute: 0 })).toBe("সকাল ৬:০০");
    expect(typeof formatTime()).toBe("string");
  });
  it("rejects bad input", () => {
    expect(() => formatTime("24:00")).toThrow(RangeError);
    expect(() => formatTime("not a time")).toThrow(TypeError);
    expect(() => formatTime("10:00", { style: "x" as "clock" })).toThrow(RangeError);
    expect(() => formatTime({ year: 2026, month: 2, day: 30 })).toThrow(RangeError);
    expect(() => formatTime({ year: 2026, month: 1, day: 1, hour: 25 })).toThrow(RangeError);
    expect(() => formatTime({ year: 2026, month: 1, day: 1.5 })).toThrow(TypeError);
    expect(() => formatTime(null as unknown as string)).toThrow(TypeError);
  });
});

describe("relativeTime", () => {
  const base = new Date("2026-12-14T12:00:00Z");
  const at = (sec: number) => new Date(base.getTime() + sec * 1000);
  it("past and future", () => {
    expect(relativeTime(at(-30), base)).toBe("এইমাত্র");
    expect(relativeTime(at(20), base)).toBe("এইমাত্র");
    expect(relativeTime(at(-5 * 60), base)).toBe("৫ মিনিট আগে");
    expect(relativeTime(at(3 * 3600), base)).toBe("৩ ঘণ্টা পরে");
    expect(relativeTime(at(-26 * 3600), base)).toBe("গতকাল");
    expect(relativeTime(at(30 * 3600), base)).toBe("আগামীকাল");
    expect(relativeTime(at(-3 * 86400), base)).toBe("৩ দিন আগে");
    expect(relativeTime(at(-14 * 86400), base)).toBe("২ সপ্তাহ আগে");
    expect(relativeTime(at(-90 * 86400), base)).toBe("৩ মাস আগে");
    expect(relativeTime(at(800 * 86400), base)).toBe("২ বছর পরে");
    expect(relativeTime(at(-5 * 60), base, { digits: "en" })).toBe("5 মিনিট আগে");
  });
  it("accepts strings and parts", () => {
    expect(relativeTime("2026-12-14T11:00:00Z", "2026-12-14T12:00:00Z")).toBe("১ ঘণ্টা আগে");
    expect(
      relativeTime(
        { year: 2026, month: 12, day: 14, hour: 18 },
        { year: 2026, month: 12, day: 14, hour: 20 },
      ),
    ).toBe("২ ঘণ্টা আগে");
    expect(typeof relativeTime(Date.now() - 1000)).toBe("string");
    expect(() => relativeTime("nope", base)).toThrow(TypeError);
  });
});
