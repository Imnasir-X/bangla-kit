import { describe, expect, it } from "vitest";
import {
  add,
  cmp,
  div,
  floor,
  isZero,
  make,
  mul,
  q,
  qParse,
  sub,
  toDecimal,
  toNumber,
} from "../src/internal/rational.js";

describe("rational", () => {
  it("keeps fractions in lowest terms with a positive denominator", () => {
    expect(make(2n, 4n)).toEqual({ n: 1n, d: 2n });
    expect(make(1n, -2n)).toEqual({ n: -1n, d: 2n });
    expect(make(0n, 5n)).toEqual({ n: 0n, d: 1n });
    expect(() => make(1n, 0n)).toThrow(RangeError);
  });
  it("reads numbers, Bangla digits and fractions exactly", () => {
    expect(q("435.6")).toEqual({ n: 2178n, d: 5n });
    expect(q("১,২৫০.৫")).toEqual(q("1250.5"));
    expect(q(-0.25)).toEqual({ n: -1n, d: 4n });
    expect(qParse("100000000/9290304")).toEqual(make(100000000n, 9290304n));
    expect(qParse("720")).toEqual({ n: 720n, d: 1n });
    expect(() => qParse("1/2/3")).toThrow(TypeError);
    expect(() => qParse("1/0")).toThrow(RangeError);
  });
  it("does exact arithmetic", () => {
    expect(toDecimal(add(q("0.1"), q("0.2")), 10)).toBe("0.3");
    expect(toDecimal(sub(q(1), q("0.9")), 10)).toBe("0.1");
    expect(toDecimal(mul(q("1.1"), q("1.1")), 10)).toBe("1.21");
    expect(toDecimal(div(q(1), q(3)), 6)).toBe("0.333333");
    expect(() => div(q(1), q(0))).toThrow(RangeError);
    expect(cmp(q("0.5"), q("0.25"))).toBe(1);
    expect(cmp(q("0.25"), q("0.5"))).toBe(-1);
    expect(cmp(q("0.5"), q("0.50"))).toBe(0);
    expect(isZero(q(0))).toBe(true);
    expect(isZero(q(1))).toBe(false);
    expect(toNumber(q("0.125"))).toBe(0.125);
  });
  it("floors towards negative infinity", () => {
    expect(floor(q("2.9"))).toBe(2n);
    expect(floor(q("-2.1"))).toBe(-3n);
    expect(floor(q("-2"))).toBe(-2n);
  });
  it("rounds half away from zero and trims", () => {
    expect(toDecimal(q("0.125"), 2)).toBe("0.13");
    expect(toDecimal(q("-0.125"), 2)).toBe("-0.13");
    expect(toDecimal(q("0.124"), 2)).toBe("0.12");
    expect(toDecimal(q("2.5"), 0)).toBe("3");
    expect(toDecimal(q("1.50"), 4)).toBe("1.5");
    expect(toDecimal(q("1.50"), 4, false)).toBe("1.5000");
    expect(toDecimal(q("750"), 2, false)).toBe("750.00");
    expect(toDecimal(q("-0.001"), 2)).toBe("0");
    expect(toDecimal(q("-0.001"), 2, false)).toBe("0.00");
    expect(toDecimal(q("0.5"), 0)).toBe("1");
  });
});
