import { describe, expect, it } from "vitest";
import { checkSmsCampaign } from "../src/index.js";

// Every number and message here is made up.
const BILL =
  "Dear customer, your bill of ৳1,250 is due on 25 December. Please pay before the date to avoid a late fee. Thank you.";
const codes = (c: ReturnType<typeof checkSmsCampaign>, i: number) =>
  c.lines[i]?.issues.map((x) => x.code);

describe("checkSmsCampaign", () => {
  it("adds up a list of messages with the number of people for each", () => {
    const c = checkSmsCampaign(
      [
        { text: BILL, recipients: 1000 },
        { text: "ক".repeat(71), recipients: 10 },
      ],
      { costPerSegment: { "GSM-7": "0.35", "UCS-2": "0.25" } },
    );
    expect(c.lines[0]).toMatchObject({
      encoding: "UCS-2",
      segments: 2,
      newEncoding: "GSM-7",
      newSegments: 1,
      cost: "500.00",
      newCost: "350.00",
      counted: true,
      issues: [],
    });
    expect(c.lines[0]?.newText).toContain("bill of Tk 1,250");
    expect(c.lines[1]).toMatchObject({ segments: 2, newSegments: 2, unitsToNextSaving: 1 });
    expect(c.lines[1]?.phone).toBeUndefined();
    expect(c.totals).toEqual({
      rows: 2,
      recipients: 1010,
      sms: 2020,
      newSms: 1020,
      cost: "505.00",
      newCost: "355.00",
      saved: "150.00",
      savedByText: "150.00",
      savedByDuplicates: "0.00",
    });
  });

  it("finds bad numbers, repeats and people who get two messages", () => {
    const c = checkSmsCampaign(
      [
        { text: BILL, phone: "01712-345678" },
        { text: ` ${BILL}`, phone: "+880 1712 345678" },
        { text: "Hello", phone: "০১৭১২৩৪৫৬৭৮" },
        { text: "Hello", phone: "01212345678" },
        { text: "Hello" },
        { text: "  ", phone: "01812345678" },
      ],
      { costPerSegment: "0.50" },
    );
    expect(c.lines[0]).toMatchObject({ phone: "01712345678", issues: [] });
    expect(c.lines[1]?.issues).toEqual([{ code: "duplicate", row: 0 }]);
    expect(c.lines[1]?.newCost).toBe("0.00");
    expect(c.lines[2]?.issues).toEqual([{ code: "same-phone", row: 0 }]);
    expect(codes(c, 3)).toEqual(["bad-phone"]);
    expect(codes(c, 4)).toEqual(["bad-phone"]);
    expect(c.lines[4]).toMatchObject({ counted: false });
    expect(c.lines[4]?.cost).toBeUndefined();
    expect(codes(c, 5)).toEqual(["no-text"]);
    expect(c.issues).toEqual({
      "no-text": 1,
      "bad-phone": 2,
      duplicate: 1,
      "same-phone": 1,
      placeholder: 0,
      bijoy: 0,
    });
    // 2 + 2 + 1 SMS as it is. Then 1 + 1: the cheaper bill once, and Hello.
    expect(c.totals).toMatchObject({
      rows: 3,
      sms: 5,
      newSms: 2,
      cost: "2.50",
      newCost: "1.00",
      saved: "1.50",
      savedByText: "1.00",
      savedByDuplicates: "0.50",
    });
  });

  it("never counts a row that cannot be sent as a saving", () => {
    const c = checkSmsCampaign([{ text: BILL, phone: "123" }], { costPerSegment: 1 });
    expect(c.totals).toMatchObject({ rows: 0, sms: 0, cost: "0.00", saved: "0.00" });
  });

  it("can be told to check numbers, or not to", () => {
    expect(codes(checkSmsCampaign([{ text: "Hi" }], { phones: true }), 0)).toEqual(["bad-phone"]);
    expect(codes(checkSmsCampaign([{ text: "Hi", phone: "1" }], { phones: false }), 0)).toEqual([]);
  });

  it("points out blanks and old Bijoy text", () => {
    const c = checkSmsCampaign([
      { text: "Dear {name}, dear {name}, [Name] <নাম> %due% #id# {{ first name }}" },
      { text: "Avgvi †mvbvi evsjv‡`k" },
      { text: "Get 50% off [1] 5 < 6 > 2, call *121# today" },
    ]);
    expect(c.lines[0]?.issues).toEqual([
      {
        code: "placeholder",
        found: ["{name}", "[Name]", "<নাম>", "%due%", "#id#", "{{ first name }}"],
      },
    ]);
    expect(codes(c, 1)).toEqual(["bijoy"]);
    expect(codes(c, 2)).toEqual([]);
  });

  it("gives no costs without prices", () => {
    const c = checkSmsCampaign([{ text: BILL }, { text: BILL }]);
    expect(c.totals).toEqual({ rows: 2, recipients: 2, sms: 4, newSms: 2 });
    expect(c.lines[0]?.cost).toBeUndefined();
    expect(checkSmsCampaign([]).totals.rows).toBe(0);
  });

  it("keeps prices exact, and adds before it rounds", () => {
    const rows = Array.from({ length: 3 }, () => ({ text: "Hello" }));
    const c = checkSmsCampaign(rows, { costPerSegment: "0.335" });
    expect(c.lines[0]?.cost).toBe("0.34");
    expect(c.totals.cost).toBe("1.01"); // 1.005, not 3 times 0.34
    // A price gap of a tenth of a poisha still decides
    const close = checkSmsCampaign([{ text: "Offer – now" }], {
      costPerSegment: { "GSM-7": "0.250", "UCS-2": "0.251" },
    });
    expect(close.lines[0]?.newText).toBe("Offer - now");
  });

  it("passes the limits of a gateway on", () => {
    const limits = { "UCS-2": { single: 60, multi: 57 } };
    expect(checkSmsCampaign([{ text: "ক".repeat(65) }], { limits }).totals.sms).toBe(2);
  });

  it("refuses input that is not a list of rows", () => {
    expect(() => checkSmsCampaign("x" as never)).toThrow(TypeError);
    expect(() => checkSmsCampaign([{} as never])).toThrow("Row 0 has no text");
    expect(() => checkSmsCampaign([{ text: "a", recipients: 1.5 }])).toThrow(RangeError);
    expect(() => checkSmsCampaign([{ text: "a", recipients: -1 }])).toThrow(RangeError);
  });

  it("handles a list of 50,000 rows", () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => ({
      text: BILL,
      phone: `017${String(i).padStart(8, "0")}`,
    }));
    expect(checkSmsCampaign(rows, { costPerSegment: "0.35" }).totals.saved).toBe("17500.00");
  });
});
