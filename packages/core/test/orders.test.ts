import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LONGEST_ORDER, readOrder, type OrderReading } from "../src/orders.js";
import { judge, PARTS, tally, type Case } from "./orders/score.js";

const load = (name: string): Case[] =>
  JSON.parse(readFileSync(new URL(`./orders/${name}.json`, import.meta.url), "utf8")) as Case[];
const SETS = ["tuning", "held-out", "held-out-2", "held-out-3", "held-out-4"];
const values = (r: OrderReading): (string | null | undefined)[] => PARTS.map((p) => r[p]?.value);

describe("readOrder", () => {
  it("reads one long Banglish sentence", () => {
    const r = readOrder(
      "vai amar nam Rakib Hasan, basa 12 road 5 sector 11 uttara dhaka. number 01700000001. kalo panjabi ta 42 size 1 ta nibo, 1250 tk cash on",
    );
    expect(values(r)).toEqual([
      "Rakib Hasan",
      "01700000001",
      "Uttara, Dhaka",
      "basa 12 road 5 sector 11 uttara dhaka",
      "kalo panjabi 42 size 1 ta",
      "1250",
    ]);
    expect(r).toMatchObject({ ready: true, missing: [], rest: [] });
    expect(r.area).toMatchObject({ district: "Dhaka", place: "Uttara", sure: true });
  });

  it("reads a form in Bangla", () => {
    const r = readOrder(
      "নামঃ মোঃ আব্দুল করিম\nমোবাইলঃ ০১৮০০-০০০০০২\nঠিকানাঃ কলেজ রোড, দেবিদ্বার, কুমিল্লা\nপণ্যঃ লাল শাড়ি\nমূল্যঃ ১,২৫০/-",
    );
    expect(values(r)).toEqual([
      "মোঃ আব্দুল করিম",
      "01800000002",
      "Debidwar, Cumilla",
      "কলেজ রোড, দেবিদ্বার, কুমিল্লা",
      "লাল শাড়ি",
      "1250",
    ]);
    expect(r.ready).toBe(true);
  });

  it("asks when a phone number cannot be right", () => {
    expect(readOrder("Rakib, 0170000001").phone).toEqual({
      value: null,
      said: "0170000001",
      sure: false,
      others: [],
      why: "It has 10 digits, not 11",
    });
    expect(readOrder("Rakib, 017000000012").phone!.why).toBe("It has 12 digits, not 11");
    // The 2 is how many caps, and not the last digit of the phone.
    expect(readOrder("Rakib 0170000001 2 ta cap").phone!.value).toBeNull();
    expect(readOrder("Rakib 01700000001 2 ta cap").phone).toMatchObject({
      value: "01700000001",
      sure: true,
    });
    expect(readOrder("size 28. 01700000001").phone!.value).toBe("01700000001");
    expect(readOrder("o17OOOOOOO1").phone).toMatchObject({ value: null, sure: false });
    expect(readOrder("01700000001, 0180000000").phone).toMatchObject({
      value: "01700000001",
      sure: false,
      why: "Another number is written wrong",
    });
    expect(readOrder("NID 1990123456789, bill 12").phone).toBeNull();
  });

  it("chooses between two numbers only when the message does", () => {
    expect(readOrder("01700000001 / 01800000002").phone).toMatchObject({
      sure: false,
      others: ["01800000002"],
    });
    expect(readOrder("phone 01700000001, bkash 01800000002").phone).toMatchObject({
      value: "01700000001",
      sure: true,
      others: ["01800000002"],
    });
    expect(readOrder("whatsapp: 01700000001").phone!.sure).toBe(false);
    expect(readOrder("01700000001, 01700000001").phone!.others).toEqual([]);
  });

  it("does not choose between districts that share a name", () => {
    expect(readOrder("nam Mim, thana Kaliganj").area).toMatchObject({ sure: false });
    expect(readOrder("nam Mim, Kaliganj, Gazipur").area).toMatchObject({
      value: "Kaliganj, Gazipur",
      sure: true,
    });
    expect(readOrder("Mirpur 10").area).toMatchObject({ district: "Dhaka", sure: true });
    expect(readOrder("Mirpur, Kushtia").area).toMatchObject({ district: "Kushtia", sure: true });
    expect(readOrder("Savar, Khulna").area!.why).toBe("The places are in different districts");
    expect(readOrder("Dinajpur").area).toMatchObject({
      sure: true,
      why: "No thana or upazila is named",
    });
    expect(readOrder("thana kotwali, jela dinajpur").area!.place).toBe("Dinajpur Sadar");
  });

  it("does not take ordinary words for places", () => {
    // তালা is a lock and an upazila, and চাকরি sounds like Chakaria.
    expect(readOrder("একটা তালা লাগবে").area).toBeNull();
    expect(readOrder("আমার চাকরি নাই").area?.sure ?? false).toBe(false);
    expect(readOrder("তালা, সাতক্ষীরা").area!.value).toBe("Tala, Satkhira");
    expect(readOrder("Tangail saree ta nibo").area).toBeNull();
    expect(readOrder("Dhakar baire delivery den?").area).toBeNull();
    expect(readOrder("dhaka te delivery koto?").area!.sure).toBe(false);
  });

  it("says when an amount is not the bill", () => {
    const amount = (text: string): unknown => {
      const a = readOrder(text).amount;
      return a && [a.value, a.sure, a.others];
    };
    expect(amount("cap 850 tk")).toEqual(["850", true, []]);
    expect(amount("2 ta cap 850 tk")).toEqual(["850", false, ["1700"]]);
    expect(amount("2 ta cap, total 850 tk")).toEqual(["850", true, []]);
    expect(amount("3 ta cap, 200 tk kore")).toEqual(["200", false, ["600"]]);
    expect(amount("price 750, delivery 100")).toEqual(["750", false, ["850"]]);
    expect(amount("750+100")).toEqual(["850", false, ["750"]]);
    expect(amount("750 + 100 delivery = 850")).toEqual(["850", true, []]);
    expect(amount("total 1000, advance 300")).toEqual(["1000", false, ["700"]]);
    expect(amount("total 1000 tk, total 1100 tk")).toEqual(["1100", false, ["1000"]]);
    expect(amount("shirt 500 tk, cap 200 tk")).toEqual(["500", false, ["200"]]);
    expect(amount("advance 300 disi")).toBeNull();
    expect(amount("delivery charge 60 taka")).toBeNull();
    expect(amount("1200 takar juta")).toEqual(["1200", false, []]);
    expect(amount("850 taka?")).toEqual(["850", false, []]);
    expect(amount("cap\n1200")).toEqual(["1200", false, []]);
    expect(amount("১ হাজার ২০০ টাকা")).toEqual(["1200", true, []]);
    expect(amount("12 sho taka")).toEqual(["1200", true, []]);
    expect(amount("1.5k taka")).toEqual(["1500", true, []]);
    expect(amount("দেড় হাজার টাকা")).toEqual(["1500", true, []]);
    expect(amount("dui hajar taka")).toEqual(["2000", true, []]);
    expect(amount("দেড় হাজার টাকার জুতা")).toEqual(["1500", false, []]);
    expect(amount("কিছু টাকা")).toBeNull();
    expect(amount("3 taka, size 42")).toBeNull();
  });

  it("lists what is missing and what fits nowhere", () => {
    const r = readOrder("Tuhin 01600000001 Keraniganj, Dhaka. Drone 1 pc. friday er moddhe chai");
    expect(r.missing).toEqual(["amount"]);
    expect(r.ready).toBe(false);
    expect(r.rest).toEqual(["friday"]);
    expect(readOrder("").missing).toHaveLength(6);
  });

  it("keeps what the customer wrote next to what it made of it", () => {
    const r = readOrder("২ টা গেঞ্জি নিবো একটা কালো");
    expect(r.product).toMatchObject({ value: "২ টা গেঞ্জি একটা কালো", sure: true });
    expect(r.product!.said).toBe("২ টা গেঞ্জি নিবো একটা কালো");
    // The joiner in র‍্যাকেট stays.
    expect(readOrder("একটা র‍্যাকেট লাগবে").product!.value).toContain("র‍্যাকেট");
  });

  it("tells the name from the goods next to it", () => {
    const labelled = readOrder("product: silk saree, Rakib Hasan, Savar Dhaka, 01700000001");
    expect(labelled.name).toMatchObject({ value: "Rakib Hasan", sure: true });
    expect(labelled.product!.value).toBe("silk saree");
    const asked = readOrder("kalo shirt er dam koto. Rakib Hasan 01700000001");
    expect(asked.name!.value).toBe("Rakib Hasan");
    expect(asked.product).toMatchObject({ value: "kalo shirt", sure: false });
    const two = readOrder("Rakib Hasan, Savar Dhaka. Sumon Ahmed, 01700000001. shirt 1 ta");
    expect(two.name).toMatchObject({ sure: false, others: ["Rakib Hasan"] });
    expect(readOrder("vai one shirt diben").product!.value).toBe("one shirt");
  });

  it("does not pick one of two places that sound equally close", () => {
    const { area } = readOrder("gabtili Bogura");
    expect(area).toMatchObject({ district: "Bogura", value: "Bogura" });
    expect(area!.place).toBeUndefined();
    expect(readOrder("gabtali Bogura").area!.place).toBe("Gabtali");
  });

  it("refuses what is not one message", () => {
    expect(() => readOrder(5 as never)).toThrow(TypeError);
    expect(() => readOrder("a".repeat(LONGEST_ORDER + 1))).toThrow(RangeError);
  });
});

describe("the order messages", () => {
  it.each(SETS)("%s: a phone number is never wrong", (name) => {
    for (const c of load(name)) {
      const { phone } = readOrder(c.text);
      if (phone?.value && c.p) expect([phone.value, ...phone.others], c.text).toContain(c.p);
    }
  });

  // The first scores, which are the fair ones, are in docs/orders.md. This only keeps them from
  // getting worse.
  it.each(SETS)("%s: few fields are wrong without a warning", (name) => {
    const cases = load(name);
    const score = tally(cases.map((c) => judge(c, readOrder(c.text))));
    if (process.env.SHOW) console.table(score);
    const wrong = PARTS.reduce((n, p) => n + score[p].wrong, 0);
    expect(wrong / (cases.length * PARTS.length)).toBeLessThan(0.025);
  });

  it("the page can explain every reason in Bangla", () => {
    const page = readFileSync(
      new URL("../../../docs/playground/order-reader/index.html", import.meta.url),
      "utf8",
    );
    const reasons = SETS.flatMap(load).flatMap((c) => {
      const r = readOrder(c.text);
      return PARTS.map((p) => r[p]?.why).filter((w) => w && !/^It has \d+ digits/.test(w));
    });
    for (const why of new Set(reasons)) expect(page).toContain(`"${why}": "`);
  });
});
