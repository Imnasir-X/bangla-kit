import { describe, expect, it } from "vitest";
import {
  banglaSearchKey,
  checkBangla,
  compactNumber,
  formatLakh,
  normalizeBangla,
  slugify,
} from "../src/index.js";
import { banglishToBangla } from "../src/banglish.js";
import { hideDetails, readFigures } from "../src/guard.js";
import { readMessages, TELCO_PACK } from "../src/messages.js";
import { fromSpeech, toSpeech } from "../src/voice.js";

// One message from a stranger must not stop a server. Before this test, 20 KB of hidden characters
// took checkBangla more than a minute.
const RUNS: Record<string, (text: string) => unknown> = {
  checkBangla,
  normalizeBangla: (t) => normalizeBangla(t),
  banglaSearchKey: (t) => banglaSearchKey(t),
  slugify: (t) => slugify(`a${t}`),
  readMessages: (t) => readMessages([t], TELCO_PACK),
  hideDetails: (t) => hideDetails(t),
  readFigures,
  banglishToBangla: (t) => banglishToBangla(t),
  fromSpeech: (t) => fromSpeech(t),
  toSpeech: (t) => toSpeech(t),
};
const SHAPES = ["\u200B", "\u09BE", "\u09CD", "ক", "a", "1", "1,", "1 ", "a.", "-", "কোটি", "এক "];

describe("long and strange text", () => {
  it.each(Object.keys(RUNS))("%s answers in a moment", { timeout: 60_000 }, (name) => {
    for (const shape of SHAPES) {
      const text = shape.repeat(20_000 / shape.length);
      const start = performance.now();
      RUNS[name]!(text);
      expect(performance.now() - start, JSON.stringify(shape)).toBeLessThan(5000);
    }
  });

  it("groups very long numbers", () => {
    const start = performance.now();
    expect(formatLakh("1".repeat(100_000))).toHaveLength(100_000 + 49_999);
    expect(compactNumber("1".repeat(1000))).toContain("কোটি");
    expect(performance.now() - start).toBeLessThan(5000);
  });

  it("keeps the same answers", () => {
    expect(formatLakh("1234567890")).toBe("1,23,45,67,890");
    expect(formatLakh("123456789")).toBe("12,34,56,789");
    expect(formatLakh("1234")).toBe("1,234");
    expect(normalizeBangla("\u09BF\u200B\u200Bক")).toBe(normalizeBangla("\u09BFক"));
  });
});
