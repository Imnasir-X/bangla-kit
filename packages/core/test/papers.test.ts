import { describe, expect, it } from "vitest";
import { comparePapers, readDate } from "../src/papers.js";
import type { PaperCheck } from "../src/papers.js";
import fixture from "./fixtures/papers.json" with { type: "json" };

/** "MD. ABDUL K<O>RIM": what differs is in < >. */
const marked = (r: PaperCheck): string[] =>
  r.values.map((v) => v.parts.map((p) => (p.differs ? `<${p.text}>` : p.text)).join(""));

describe("readDate", () => {
  it.each(fixture.dates)("%s from %s", (iso, text) => {
    expect(readDate(text as string)).toBe(iso);
  });
  it("refuses what is not text", () => {
    expect(() => readDate(1999 as unknown as string)).toThrow(TypeError);
  });
});

describe("comparePapers with names", () => {
  it.each(fixture.names)("%s: %s | %s", (verdict, a, b) => {
    const r = comparePapers("name", [a as string, b as string]);
    expect(r.verdict).toBe(verdict);
    expect(comparePapers("name", [b as string, a as string]).verdict).toBe(verdict);
    // The marks never change the text.
    r.values.forEach((v) =>
      expect(
        v.parts
          .map((p) => p.text)
          .join("")
          .replace(/\s+/g, " "),
      ).toBe(v.input.trim().replace(/\s+/g, " ")),
    );
  });

  it("marks the paper that is not like the others", () => {
    expect(
      marked(comparePapers("name", ["MD. ABDUL KARIM", "MOHAMMAD ABDUL KARIM", "MD ABDUL KARIM"])),
    ).toEqual(["MD. ABDUL KARIM", "<MOHAMMAD> ABDUL KARIM", "MD ABDUL KARIM"]);
  });

  it("marks both when only two papers have the name", () => {
    expect(marked(comparePapers("name", ["MD. ABDUL KARIM", "", "MD. ABDUL KORIM"]))).toEqual([
      "MD. ABDUL K<A>RIM",
      "",
      "MD. ABDUL K<O>RIM",
    ]);
    expect(marked(comparePapers("name", ["ফাতেমা বেগম", "ফাতিমা বেগম"]))).toEqual([
      "ফা<তে>মা বেগম",
      "ফা<তি>মা বেগম",
    ]);
  });

  it("says which word a paper does not have", () => {
    const r = comparePapers("name", ["ABDUL KARIM", "MD ABDUL KARIM MIA"]);
    expect(r.values.map((v) => v.missing)).toEqual([["MD", "MIA"], []]);
    expect(marked(r)[1]).toBe("<MD> ABDUL KARIM <MIA>");
  });

  it("compares letters only inside one script", () => {
    const r = comparePapers("name", ["MD. ABDUL KARIM", "মোঃ আব্দুল করিম", "MD. ABDUL KORIM"]);
    expect(r.verdict).toBe("spelling");
    expect(marked(r)[1]).toBe("মোঃ আব্দুল করিম");
  });

  it("needs two papers", () => {
    expect(comparePapers("name", ["", " ", "KARIM"]).verdict).toBe("too-few");
    expect(comparePapers("name", []).values).toEqual([]);
  });
});

describe("comparePapers with dates", () => {
  it("compares the day, not how it is written", () => {
    const r = comparePapers("date", ["12/03/1999", "১২ মার্চ ১৯৯৯", ""]);
    expect(r.verdict).toBe("same");
    expect(r.values.map((v) => v.iso)).toEqual(["1999-03-12", "1999-03-12", undefined]);
  });

  it("sees that the day and month changed places", () => {
    const r = comparePapers("date", ["12/03/1999", "03/12/1999"]);
    expect([r.verdict, r.swapped]).toEqual(["different", true]);
    expect(comparePapers("date", ["12/03/1999", "12/03/1998"]).swapped).toBe(false);
  });

  it("marks the odd one, and a date it cannot read", () => {
    expect(marked(comparePapers("date", ["12/03/1999", "12/03/1998", "12-3-1999"]))).toEqual([
      "12/03/1999",
      "<12/03/1998>",
      "12-3-1999",
    ]);
    const bad = comparePapers("date", ["12/03/99", "12/03/1999"]);
    expect(bad.verdict).toBe("unreadable");
    expect(marked(bad)).toEqual(["<12/03/99>", "12/03/1999"]);
  });
});

it("refuses a wrong call", () => {
  expect(() => comparePapers("phone" as "name", [])).toThrow(RangeError);
  expect(() => comparePapers("name", [1] as unknown as string[])).toThrow(TypeError);
  expect(() => comparePapers("name", "a" as unknown as string[])).toThrow(TypeError);
});
