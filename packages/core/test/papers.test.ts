import { describe, expect, it } from "vitest";
import { ageOn, comparePapers, readDate } from "../src/papers.js";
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

describe("ageOn", () => {
  const age = (birth: string, on: string): string => Object.values(ageOn(birth, on)).join("-");

  it("counts full years, months and days", () => {
    expect(age("1999-03-12", "2026-12-24")).toBe("27-9-12");
    expect(age("1999-03-12", "2026-03-11")).toBe("26-11-27");
    expect(age("1999-03-12", "2026-03-12")).toBe("27-0-0");
    expect(age("2000-01-01", "2000-01-01")).toBe("0-0-0");
    expect(age("1999-12-31", "2000-01-01")).toBe("0-0-1");
  });

  it("handles days that some months do not have", () => {
    expect(age("2000-02-29", "2023-02-28")).toBe("22-11-30");
    expect(age("2000-02-29", "2023-03-01")).toBe("23-0-0");
    expect(age("2000-02-29", "2024-02-29")).toBe("24-0-0");
    expect(age("2001-01-31", "2001-02-28")).toBe("0-0-28");
    expect(age("2001-01-31", "2001-03-01")).toBe("0-1-0");
    expect(age("2001-01-31", "2001-03-31")).toBe("0-2-0");
  });

  it("moves forward by exactly one day at a time", () => {
    for (const birth of ["2000-02-29", "2001-01-31", "2003-08-30", "1999-12-01"]) {
      let last = [-1, 0, 0];
      for (let t = Date.parse(birth); t < Date.parse(birth) + 1600 * 864e5; t += 864e5) {
        const { years, months, days } = ageOn(birth, new Date(t).toISOString().slice(0, 10));
        const now = [years, months, days];
        expect(months).toBeLessThan(12);
        const nextDay = years === last[0] && months === last[1] && days === (last[2] as number) + 1;
        expect(nextDay || days === 0).toBe(true);
        last = now;
      }
    }
  });

  it("refuses other formats and a birth after the date", () => {
    expect(() => ageOn("12/03/1999", "2026-12-24")).toThrow(RangeError);
    expect(() => ageOn("1999-02-30", "2026-12-24")).toThrow(RangeError);
    expect(() => ageOn("1999-03-12", 5 as never)).toThrow(RangeError);
    expect(() => ageOn("2026-12-25", "2026-12-24")).toThrow(RangeError);
  });
});
