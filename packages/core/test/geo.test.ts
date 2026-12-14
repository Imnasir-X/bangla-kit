import { describe, expect, it } from "vitest";
import { DIVISIONS, DISTRICTS, findDistrict, findDivision, districtsOf } from "../src/index.js";

describe("divisions and districts", () => {
  it("has 8 divisions and 64 districts with the right counts", () => {
    expect(DIVISIONS).toHaveLength(8);
    expect(DISTRICTS).toHaveLength(64);
    const counts = Object.fromEntries(DIVISIONS.map((v) => [v.en, districtsOf(v.en).length]));
    expect(counts).toEqual({
      Barishal: 6,
      Chattogram: 11,
      Dhaka: 13,
      Khulna: 10,
      Mymensingh: 4,
      Rajshahi: 8,
      Rangpur: 8,
      Sylhet: 4,
    });
  });
  it("names are unique and Bangla names are NFC", () => {
    expect(new Set(DISTRICTS.map((x) => x.en)).size).toBe(64);
    expect(new Set(DISTRICTS.map((x) => x.bn)).size).toBe(64);
    for (const x of [...DISTRICTS, ...DIVISIONS]) expect(x.bn).toBe(x.bn.normalize("NFC"));
  });
  it("finds districts by English, Bangla and old spellings", () => {
    expect(findDistrict("Cumilla")?.bn).toBe("কুমিল্লা");
    expect(findDistrict("comilla")?.en).toBe("Cumilla");
    expect(findDistrict("কুমিল্লা")?.division).toBe("Chattogram");
    expect(findDistrict("Coxs bazar")?.en).toBe("Cox's Bazar");
    expect(findDistrict("Cox’s Bazar")?.en).toBe("Cox's Bazar");
    expect(findDistrict("Bogra District")?.en).toBe("Bogura");
    expect(findDistrict("যশোর জেলা")?.en).toBe("Jashore");
    expect(findDistrict("Chapainawabganj")?.en).toBe("Chapai Nawabganj");
    expect(findDistrict("Atlantis")).toBeUndefined();
    expect(() => findDistrict(1 as unknown as string)).toThrow(TypeError);
  });
  it("finds divisions", () => {
    expect(findDivision("Chittagong")?.en).toBe("Chattogram");
    expect(findDivision("বরিশাল বিভাগ")?.en).toBe("Barishal");
    expect(districtsOf("সিলেট").map((x) => x.en)).toEqual([
      "Habiganj",
      "Moulvibazar",
      "Sunamganj",
      "Sylhet",
    ]);
    expect(() => districtsOf("Nowhere")).toThrow(RangeError);
    expect(() => findDivision(1 as unknown as string)).toThrow(TypeError);
  });
});
