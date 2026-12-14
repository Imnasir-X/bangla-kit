import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bdPhone, bdNid, bdTin, bdBin, bdPostcode, bdWallet, bdDistrict } from "../src/zod.js";

describe("zod schemas", () => {
  it("validates and normalises a whole form", () => {
    const form = z.object({
      phone: bdPhone(),
      nid: bdNid(),
      tin: bdTin(),
      bin: bdBin(),
      postcode: bdPostcode(),
      bkash: bdWallet("bkash"),
      district: bdDistrict(),
    });
    expect(
      form.parse({
        phone: "০১৭১২-৩৪৫৬৭৮",
        nid: "1234 567 890",
        tin: "1234-5678-9012",
        bin: "000123456",
        postcode: "১২০৯",
        bkash: "+880 1812-345678",
        district: "Comilla",
      }),
    ).toEqual({
      phone: "+8801712345678",
      nid: "1234567890",
      tin: "123456789012",
      bin: "000123456",
      postcode: "1209",
      bkash: "01812345678",
      district: "Cumilla",
    });
  });
  it("phone output options", () => {
    expect(bdPhone({ output: "national" }).parse("+8801712345678")).toBe("01712345678");
    expect(bdPhone({ output: "raw" }).parse("01712-345678")).toBe("01712-345678");
  });
  it("reports readable errors", () => {
    const r = bdPhone().safeParse("01212345678");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("Enter a valid Bangladeshi mobile number");
    expect(bdPhone({ message: "ভুল নম্বর" }).safeParse("1").error?.issues[0]?.message).toBe(
      "ভুল নম্বর",
    );
    for (const s of [bdNid(), bdTin(), bdBin(), bdPostcode(), bdWallet("rocket"), bdDistrict()]) {
      expect(s.safeParse("x").success).toBe(false);
    }
    expect(bdWallet("nagad", "custom").safeParse("x").error?.issues[0]?.message).toBe("custom");
  });
});
