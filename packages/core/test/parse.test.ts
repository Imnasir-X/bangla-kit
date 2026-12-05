import { describe, expect, it } from "vitest";
import { formatLakh } from "../src/index.js";

describe("numeric string grouping", () => {
  it.each(["12,50", "1,2,3", ",5,", "1,,2", ",", "1,23,45", "12,3456", "1,2345,678"])(
    "rejects bad grouping %s",
    (bad) => expect(() => formatLakh(bad)).toThrow(TypeError),
  );

  it.each(["999", "1,234", "12,345", "1,234,567", "12,34,567", "1,23,456"])("accepts %s", (good) =>
    expect(() => formatLakh(good)).not.toThrow(),
  );

  it("parses every formatLakh output, in both digit sets", () => {
    const values = [0, 1, 99, 999, 1000, 12345, 123456, 1234567, 123456789, 1234567890123];
    for (const digits of ["en", "bn"] as const) {
      for (const n of values) {
        const out = formatLakh(n, { digits });
        expect(() => formatLakh(out)).not.toThrow();
        expect(formatLakh(out, { digits })).toBe(out);
      }
    }
  });

  it("keeps the sign and the fraction", () => {
    expect(formatLakh("-12,34,567.89")).toBe("-12,34,567.89");
    expect(formatLakh("+1,234.5")).toBe("1,234.5");
  });
});
