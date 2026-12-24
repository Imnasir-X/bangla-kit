import { describe, expect, it } from "vitest";
import { DISTRICTS } from "../src/geo.js";
import { UPAZILAS, UPAZILAS_AS_OF, findUpazila, upazilasOf } from "../src/upazilas.js";
import { UPAZILA_ALIASES } from "../src/upazilas-data.js";

describe("upazilas", () => {
  it("covers every district, with no name twice in one", () => {
    expect(UPAZILAS_AS_OF).toMatch(/^\d{4}-\d\d$/);
    // 495 before 2026, five gazetted in May 2026 and three in July 2026.
    expect(UPAZILAS).toHaveLength(503);
    expect(new Set(UPAZILAS.map((u) => u.district))).toEqual(new Set(DISTRICTS.map((d) => d.en)));
    for (const key of ["en", "bn"] as const)
      expect(new Set(UPAZILAS.map((u) => `${u.district}/${u[key]}`)).size).toBe(503);
  });

  it("writes each name in its own script", () => {
    for (const u of UPAZILAS) {
      expect(u.en).toMatch(/^[A-Z][A-Za-z' ]+$/);
      expect(u.bn).toMatch(/^[\u0980-\u09FF ]+$/);
      expect(u.bn).toBe(u.bn.normalize("NFC"));
    }
  });

  it("has a real upazila behind every other name", () => {
    for (const [district, en, ...others] of UPAZILA_ALIASES)
      for (const name of others) expect(findUpazila(name, district)[0]?.en).toBe(en);
  });

  it("finds by either script, an old name or with the word upazila", () => {
    expect(findUpazila("ইন্দুরকানী")[0]?.en).toBe("Zianagar");
    expect(findUpazila("South Sunamganj")[0]?.bn).toBe("শান্তিগঞ্জ");
    expect(findUpazila("savar upazila")[0]?.district).toBe("Dhaka");
    expect(findUpazila("সাভার উপজেলা")[0]?.district).toBe("Dhaka");
    expect(findUpazila("Gulshan")).toEqual([]);
  });

  it("returns every upazila with a shared name, or one when the district is given", () => {
    expect(findUpazila("Shibganj").map((u) => u.district)).toEqual(["Bogura", "Chapai Nawabganj"]);
    expect(findUpazila("Shibganj", "Bogra")).toHaveLength(1);
    expect(upazilasOf("ঢাকা").map((u) => u.en)).toEqual([
      "Dhamrai",
      "Dohar",
      "Keraniganj",
      "Nawabganj",
      "Savar",
    ]);
  });

  it("refuses a district it does not know and a name that is not text", () => {
    expect(() => upazilasOf("Atlantis")).toThrow(RangeError);
    expect(() => findUpazila(5 as never)).toThrow(TypeError);
  });
});
