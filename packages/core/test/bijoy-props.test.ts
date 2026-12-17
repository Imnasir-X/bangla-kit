import { describe, expect, it } from "vitest";
import { bijoyToUnicode, checkBangla, unicodeToBijoy } from "../src/index.js";
import { mulberry32, randomBanglaWord } from "./helpers/prng.js";

describe("Bijoy round trips (random words)", () => {
  const rnd = mulberry32(5150);
  const words = Array.from({ length: 3000 }, () => randomBanglaWord(rnd));

  it("unicode -> bijoy -> unicode gives back the same text", () => {
    const bad: string[] = [];
    for (const w of words) {
      const b = unicodeToBijoy(w);
      if (bijoyToUnicode(b) !== w.normalize("NFC"))
        bad.push(`${w} -> ${b} -> ${bijoyToUnicode(b)}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it("canonical bijoy -> unicode -> bijoy is stable", () => {
    const bad: string[] = [];
    for (const w of words) {
      const b = unicodeToBijoy(w);
      if (unicodeToBijoy(bijoyToUnicode(b)) !== b) bad.push(`${w} -> ${b}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it("converted text has no structural errors", () => {
    const bad: string[] = [];
    for (const w of words) {
      const u = bijoyToUnicode(unicodeToBijoy(w));
      const errs = checkBangla(u).issues.filter((i) => i.severity === "error");
      if (errs.length) bad.push(`${w}: ${errs.map((e) => e.code).join(",")}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});
