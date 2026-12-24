import { describe, expect, it } from "vitest";
import {
  GOLD_PROFILES,
  LAND_PROFILES,
  WEIGHT_PROFILES,
  convertGold,
  convertLand,
  convertWeight,
  formatMeasure,
  goldPrice,
  parseMeasure,
} from "../src/index.js";
import golden from "./fixtures/units-golden.json" with { type: "json" };

type Case = { value: number; from: string; to: string; profile?: string; expect: string };

describe("golden conversions", () => {
  for (const c of golden.land as Case[]) {
    it(`land ${c.value} ${c.from} -> ${c.to} (${c.profile ?? "standard"})`, () => {
      expect(convertLand(c.value, c.from, c.to, { profile: c.profile }).value).toBe(c.expect);
    });
  }
  for (const c of golden.gold as Case[]) {
    it(`gold ${c.value} ${c.from} -> ${c.to} (${c.profile ?? "bajus"})`, () => {
      expect(convertGold(c.value, c.from, c.to, { profile: c.profile }).value).toBe(c.expect);
    });
  }
  for (const c of golden.weight as Case[]) {
    it(`weight ${c.value} ${c.from} -> ${c.to} (${c.profile ?? "standard"})`, () => {
      expect(convertWeight(c.value, c.from, c.to, { profile: c.profile }).value).toBe(c.expect);
    });
  }
  it("gold price", () => {
    const p = goldPrice(golden.price.weight, golden.price.opts);
    expect(p).toMatchObject(golden.price.expect);
    expect(p.totalText).toBe("২,৫৯,৮৭৫ টাকা");
  });
});

describe("convert", () => {
  it("returns Bangla text with units", () => {
    const r = convertLand("৫", "কাঠা", "বর্গফুট");
    expect(r).toMatchObject({
      value: "3600",
      number: 3600,
      unit: "sqft",
      unitBn: "বর্গফুট",
      profile: "standard",
    });
    expect(r.text).toBe("৩,৬০০ বর্গফুট");
    expect(r.verified).toBe(false);
    expect(convertLand(5, "katha", "sqft", { digits: "en" }).text).toBe("3,600 বর্গফুট");
  });
  it("accepts text with units as the value", () => {
    expect(convertLand("২ বিঘা ৫ কাঠা", undefined, "কাঠা").value).toBe("45");
    expect(convertGold("1 vori 8 ana", undefined, "ana").value).toBe("24");
    expect(convertLand("2 square feet", undefined, "sqft").value).toBe("2");
  });
  it("respects fractionDigits", () => {
    expect(convertLand(1, "sqm", "sqft", { fractionDigits: 2 }).value).toBe("10.76");
    expect(convertLand(1, "sqm", "sqft", { fractionDigits: 0 }).value).toBe("11");
    expect(() => convertLand(1, "sqm", "sqft", { fractionDigits: 13 })).toThrow(RangeError);
    expect(() => convertLand(1, "sqm", "sqft", { fractionDigits: 1.5 })).toThrow(RangeError);
  });
  it("rejects bad input", () => {
    expect(() => convertLand(1, "foo", "sqft")).toThrow(RangeError);
    expect(() => convertLand(1, 5 as unknown as string, "sqft")).toThrow(TypeError);
    expect(() => convertLand(1, "sqft", "sqft", { profile: "nope" })).toThrow(/Known profiles/);
    expect(() => convertLand(1, "কানি", "sqft")).toThrow(/Profiles that do: chattogram/);
    expect(() => convertLand(5, undefined, "sqft")).toThrow(TypeError);
    expect(() => convertLand("abc", undefined, "sqft")).toThrow(TypeError);
    expect(() => convertLand("5", undefined, "sqft")).toThrow(TypeError);
    expect(() => convertLand("5 6", undefined, "sqft")).toThrow(TypeError);
    expect(() => convertLand("5 foo", undefined, "sqft")).toThrow(RangeError);
  });
  it("accepts a custom profile and rejects non-positive sizes", () => {
    const profile = {
      name: "mine",
      description: "",
      units: { sqft: "1", katha: "800" },
      verified: true,
      source: "",
    };
    const r = convertLand(1, "katha", "sqft", { profile });
    expect(r).toMatchObject({ value: "800", profile: "mine", verified: true });
    expect(() =>
      convertLand(1, "katha", "sqft", {
        profile: { ...profile, units: { sqft: "1", katha: "0" } },
      }),
    ).toThrow(RangeError);
  });
  it("says for each unit whether its size has a published source", () => {
    expect(convertLand(1, "acre", "decimal").verified).toBe(true);
    expect(convertLand(1, "acre", "katha").verified).toBe(false);
    expect(convertLand("২ একর ৫ কাঠা", undefined, "decimal").verified).toBe(false);
    expect(convertLand(1, "bigha", "decimal", { profile: "decimal33" }).verified).toBe(true);
    expect(convertGold("১ ভরি ৩ আনা", undefined, "gram").verified).toBe(true);
    expect(convertGold(1, "point", "gram").verified).toBe(false);
    expect(convertWeight(1, "মণ", "কেজি").verified).toBe(true);
    expect(convertWeight(1, "পোয়া", "গ্রাম").verified).toBe(false);
    expect(convertWeight(1, "মণ", "কেজি", { profile: "market" }).verified).toBe(false);
  });
  it("gives the prices per ভরি that BAJUS published, from whole prices per gram", () => {
    // The Financial Express, August 2026: 22, 21, 18 carat and traditional gold, on two days.
    const published = [234038, 223541, 191931, 156822, 229664, 219342, 188374, 153848];
    const perGram = [20065, 19165, 16455, 13445, 19690, 18805, 16150, 13190];
    const grams = (profile: "bajus" | "tola") =>
      convertGold(1, "vori", "gram", { profile, fractionDigits: 7 }).number;
    expect(perGram.map((p) => Math.round(p * grams("bajus")))).toEqual(published);
    const other = perGram.map((p) => Math.round(p * grams("tola")));
    expect(other.filter((p, i) => p === published[i])).toEqual([]);
  });
  it("profiles are consistent", () => {
    expect(Object.keys(LAND_PROFILES)).toEqual(["standard", "decimal33", "chattogram"]);
    expect(GOLD_PROFILES.tola.verified).toBe(true);
    expect(WEIGHT_PROFILES.market.units.seer).toBe("1000");
    expect(Object.isFrozen(LAND_PROFILES)).toBe(true);
  });
  it("round trips exactly through square feet", () => {
    for (const u of ["katha", "bigha", "decimal", "acre", "chhatak", "ojutangsho", "sqyd"]) {
      const sq = convertLand(7, u, "sqft", { fractionDigits: 12 }).value;
      expect(convertLand(sq, "sqft", u, { fractionDigits: 6 }).value).toBe("7");
    }
  });
});

describe("parseMeasure", () => {
  it("adds parts in the base unit", () => {
    expect(parseMeasure("২ বিঘা ৫ কাঠা", "land")).toEqual({
      kind: "land",
      parts: [
        { value: "2", unit: "bigha" },
        { value: "5", unit: "katha" },
      ],
      total: "32400",
      baseUnit: "sqft",
    });
    expect(parseMeasure("1.5 vori and 3 ana, 2 roti", "gold").total).toBe("19.926");
  });
  it("rejects non-strings and unknown kinds", () => {
    expect(() => parseMeasure(5 as unknown as string, "land")).toThrow(TypeError);
    expect(() => parseMeasure("5 কাঠা", "wat" as "land")).toThrow(RangeError);
  });
});

describe("formatMeasure", () => {
  it("breaks into units like a deed", () => {
    expect(formatMeasure(1.75, "bigha", { kind: "land", into: ["bigha", "katha"] }).text).toBe(
      "১ বিঘা ১৫ কাঠা",
    );
    expect(
      formatMeasure(1.75, "bigha", { kind: "land", into: ["katha", "bigha"], digits: "en" }).text,
    ).toBe("1 বিঘা 15 কাঠা");
    expect(
      formatMeasure(1.75, "bigha", { kind: "land", into: ["bigha", "katha"], words: true }).text,
    ).toBe("এক বিঘা পনেরো কাঠা");
    expect(
      formatMeasure("১ ভরি ৮ আনা", null, { kind: "gold", into: ["vori", "ana", "roti"] }).parts,
    ).toEqual([
      { unit: "vori", value: "1" },
      { unit: "ana", value: "8" },
    ]);
  });
  it("carries rounding into the next unit and never shows an empty result", () => {
    const r = formatMeasure("1 বিঘা 19.999 কাঠা", null, { kind: "land", into: ["bigha", "katha"] });
    expect(r.text).toBe("২ বিঘা");
    expect(formatMeasure(0, "katha", { kind: "land", into: ["bigha", "katha"] }).text).toBe(
      "০ কাঠা",
    );
    const c = formatMeasure("5.4999 কাঠা", null, {
      kind: "land",
      into: ["katha", "chhatak"],
      fractionDigits: 0,
    });
    expect(c.parts.length).toBeGreaterThan(0);
  });
  it("rejects bad input", () => {
    expect(() => formatMeasure(1, "katha", { kind: "land", into: [] })).toThrow(RangeError);
    expect(() => formatMeasure(1, "katha", { kind: "wat" as "land", into: ["katha"] })).toThrow(
      RangeError,
    );
    expect(() => formatMeasure(-1, "katha", { kind: "land", into: ["katha"] })).toThrow(RangeError);
    expect(() =>
      formatMeasure(1, "katha", { kind: "land", into: ["katha"], fractionDigits: 99 }),
    ).toThrow(RangeError);
  });
});

describe("goldPrice", () => {
  it("accepts text and has no default VAT", () => {
    const p = goldPrice("১ ভরি", { pricePerVori: 100000 });
    expect(p).toMatchObject({
      vori: "1",
      base: "100000.00",
      making: "0.00",
      vat: "0.00",
      total: "100000.00",
    });
    expect(goldPrice({ gram: 5.832 }, { pricePerVori: 100000 }).vori).toBe("0.5");
    expect(goldPrice({ vori: 1, ana: undefined }, { pricePerVori: 1 }).total).toBe("1.00");
  });
  it("rounds half up to the paisa", () => {
    expect(goldPrice({ roti: 1 }, { pricePerVori: 1000 }).base).toBe("10.42");
  });
  it("rejects bad input", () => {
    expect(() => goldPrice("1 ভরি", {} as never)).toThrow(TypeError);
    expect(() => goldPrice("1 ভরি", null as never)).toThrow(TypeError);
    expect(() => goldPrice({ vori: -1 }, { pricePerVori: 1 })).toThrow(RangeError);
    expect(() => goldPrice({ vori: 1 }, { pricePerVori: -1 })).toThrow(RangeError);
    expect(() => goldPrice({ vori: 1 }, { pricePerVori: 1, vatPercent: -5 })).toThrow(RangeError);
  });

  describe("review fixes", () => {
    it("parseMeasure accepts a trailing dari, semicolons and a leading decimal point", () => {
      expect(parseMeasure("৫ কাঠা।", "land").total).toBe("3600");
      expect(parseMeasure("৫ কাঠা; ২ ছটাক", "land").total).toBe("3690");
      expect(parseMeasure(".5 katha", "land").total).toBe("360");
    });
  });
});
