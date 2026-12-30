import { describe, expect, it } from "vitest";
import { readFigures } from "../src/guard.js";
import { fromSpeech, toSpeech } from "../src/voice.js";
import fixture from "./fixtures/voice.json" with { type: "json" };

const today = fixture.today;
/** "money 1500", "date? 2026-12-26" when not sure, "number 5..6" for a range. */
const read = (s: string): string[] =>
  fromSpeech(s, { today }).values.map(
    (v) => `${v.kind}${v.sure ? "" : "?"} ${v.value}${v.to ? `..${v.to}` : ""}`,
  );
const one = (s: string) => fromSpeech(s, { today }).values[0]!;

describe("fromSpeech", () => {
  it.each([
    ["দের হাজার টাকা", "1000", "1500"],
    ["সারে তিন হাজার টাকা", "3000", "3500"],
    ["পুনে দুই লাখ টাকা", "200000", "175000"],
    ["সাত হাজার আষ্টশো টাকা", "7000", "7800"],
    ["দুই হাজার নশো", "2000", "2900"],
  ])("is not sure about a misheard word beside a number: %s", (said, value, other) =>
    expect(one(said)).toMatchObject({ value, sure: false, others: [other] }),
  );
  it("stays sure when that word belongs to something else", () => {
    expect(one("শ্রমিক দের দশ হাজার টাকা")).toMatchObject({ value: "10000", sure: true });
    expect(one("দেড় হাজার টাকা")).toMatchObject({ value: "1500", sure: true });
  });

  it("gives the text with digits, and the exact values", () => {
    expect(
      fromSpeech("রহিমকে দেড় হাজার টাকা পাঠাও আগামী রবিবার বিকাল চারটায়", { today }),
    ).toEqual({
      text: "রহিমকে ১,৫০০ টাকা পাঠাও আগামী রবিবার বিকাল ৪টায়",
      values: [
        { kind: "money", said: "দেড় হাজার টাকা", value: "1500", sure: true, others: [] },
        { kind: "date", said: "আগামী রবিবার", value: "2026-12-27", sure: true, others: [] },
        { kind: "time", said: "বিকাল চারটায়", value: "16:00", sure: true, others: [] },
      ].map((v) => ({ ...v, said: v.said.normalize("NFC") })),
    });
    expect(fromSpeech("পাঁচশো টাকা", { digits: "en" }).text).toBe("500 টাকা");
  });

  it.each(fixture.unseen as [string, string[]][])("%s", (said, want) =>
    expect(read(said)).toEqual(want),
  );

  it.each([
    ["+৮৮০১৭১২-৩৪৫৬৭৮", "phone 01712345678"],
    ["প্লাস আট আট শূন্য এক সাত এক দুই তিন চার পাঁচ ছয় সাত আট", "phone 01712345678"],
    ["শূন্য এক সাত এক দুই তিন চার পাঁচ ছয় সাত আট পাঁচশ টাকা", "phone 01712345678|money 500"],
    ["পিন নম্বর ৪৩২১", "code 4321"],
    ["দুই, তিন, চার, পাঁচ জন", "number 5"],
    ["দশটা বেজে পাঁচ মিনিট", "time? 10:05"],
    ["৪:৩০ pm", "time 16:30"],
    ["16:45", "time 16:45"],
    ["সন্ধ্যে সাতটায়", "time 19:00"],
    ["সকাল ৯টা am", "time 09:00"],
    ["১২:১০ এএম", "time 00:10"],
    ["৯টা পিএম", "time 21:00"],
    ["9:15 am", "time 09:15"],
    ["০:৩০", "time 00:30"],
    ["দুপুর পৌনে একটায়", "time 12:45"],
    ["সকাল আটটা পাঁচ জন", "time 08:00|number 5"],
    ["বিকাল নয়টায়", "time? 09:00"],
    ["পঁচিশটায়", "number 25"],
    ["আগামী পরশু", "date 2026-12-27"],
    ["গত পরশু", "date 2026-12-23"],
    ["এই রবিবার", "date 2026-12-27"],
    ["next friday", "date 2027-01-01"],
    ["গত মাসের ত্রিশ তারিখ", "date 2026-11-30"],
    ["গত মাসের একত্রিশ তারিখ", ""],
    ["ত্রিশ তারিখ", "date? 2026-12-30"],
    ["২০২৭ সালের জানুয়ারির ৫ তারিখ", "date 2027-01-05"],
    ["25 December 2026", "date 2026-12-25"],
    ["উনত্রিশে ফেব্রুয়ারি", "date? 2028-02-29"],
    ["ত্রিশে ফেব্রুয়ারি", ""],
    ["ত্রিশে ফেব্রুয়ারি দুই হাজার ছাব্বিশ", "number 2026"],
    ["একত্রিশে পৌষ চৌদ্দশো তেত্রিশ", "number 1433"],
    ["দশ জানুয়ারি দুই হাজার টাকা", "date? 2027-01-10|money 2000"],
    ["দুই মাস পর", "date 2027-02-25"],
    ["এক বছর আগে", "date 2025-12-25"],
    ["দুই মেয়ে", ""],
    ["পঞ্চাশ পয়সা", "money 0.50"],
    ["দেড় পয়সা", ""],
    ["এক টাকা", "money 1"],
    ["কয়েক হাজার টাকা", ""],
    ["বার বার", ""],
    ["দশেক টাকা", "money? 10"],
    ["সোয়া লাখ টাকা", "money 125000"],
    ["পাঁচ শতাংশ জমি", ""],
    ["৪জি", ""],
    ["পাঁচ দুই হাজার টাকা", "money? 2000"],
    ["একশো পাঁচ টাকা", "money 105"],
    ["৳ ৫০০", "money 500"],
    ["আধা ঘণ্টা", "number 0.5"],
    ["নয় দশমিক পাঁচ শতাংশ", "percent 9.5"],
  ])("%s is %s", (said, want) => expect(read(said).join("|")).toBe(want));

  it("counts a month from the 31st to the last day of a shorter one", () => {
    expect(fromSpeech("এক মাস পর", { today: "2027-01-31" }).values[0]?.value).toBe("2027-02-28");
  });

  it("says what else it could be", () => {
    expect(one("কাল").others).toEqual(["2026-12-24"]);
    expect(one("এক লাখ বিশ টাকা").others).toEqual(["120000"]);
    expect(one("এক কোটি বিশ টাকা").others).toEqual(["12000000"]);
    expect(one("চারটায়").others).toEqual(["04:00"]);
    // One in the night of the 25th is the 26th on a calendar.
    expect(one("আজ রাত একটায়").others).toEqual(["2026-12-26"]);
  });

  it("keeps halves in words when digits would read worse", () => {
    expect(fromSpeech("আড়াই ঘণ্টা", { today }).text).toBe("আড়াই ঘণ্টা".normalize("NFC"));
  });

  it("uses today in Bangladesh when no day is given", () => {
    const now = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);
    expect(fromSpeech("আজ").values[0]?.value).toBe(now);
  });

  it("refuses what is not text", () => {
    expect(() => fromSpeech(5 as unknown as string)).toThrow(TypeError);
    expect(() => toSpeech(5 as unknown as string)).toThrow(TypeError);
  });
});

describe("toSpeech", () => {
  it.each([
    ["বিল ৳১,২৫০.৫০", "বিল এক হাজার দুইশো পঞ্চাশ টাকা পঞ্চাশ পয়সা"],
    ["Tk 500, 750 taka, ১২.৫০ টাকা", "পাঁচশো টাকা, সাতশো পঞ্চাশ টাকা, বারো টাকা পঞ্চাশ পয়সা"],
    ["৳১.৫ লাখ, Tk 5 crore", "এক দশমিক পাঁচ লাখ টাকা, পাঁচ কোটি টাকা"],
    ["01712-345678", "শূন্য এক সাত এক দুই, তিন চার পাঁচ, ছয় সাত আট"],
    ["1234567890123", "এক দুই তিন চার পাঁচ ছয় সাত আট নয় শূন্য এক দুই তিন"],
    ["আপনার OTP 4321", "আপনার OTP চার তিন দুই এক"],
    ["*121#", "স্টার এক দুই এক হ্যাশ"],
    ["16/12/2026, 12/16/2026, 99/99/2026", /^ষোলোই ডিসেম্বর দুই হাজার ছাব্বিশ, ষোলোই ডিসেম্বর/],
    ["১৯৭১ সালের ২৬শে মার্চ", "উনিশশো একাত্তর সালের ছাব্বিশে মার্চ"],
    ["১৯৮১ থেকে ১৯৮৩ সাল", "উনিশশো একাশি থেকে উনিশশো তিরাশি সাল"],
    ["March 26, 1971, জুলাই ১৯০০", "ছাব্বিশে মার্চ উনিশশো একাত্তর, জুলাই উনিশশো"],
    ["বিকাল ৪:৩০ এ, 16:20-এ", "বিকাল সাড়ে চারটায়, বিকাল চারটা বিশ মিনিটে"],
    ["12:45 am, 1:30 pm, 2:30, 25:10", "রাত পৌনে একটা, দুপুর দেড়টা, আড়াইটা, পঁচিশ:দশ"],
    [
      "৫-৭ দিন, ১০-১৫% ছাড়, ৯.৫%",
      "পাঁচ থেকে সাত দিন, দশ থেকে পনেরো শতাংশ ছাড়, নয় দশমিক পাঁচ শতাংশ",
    ],
    ["5GB, 4G, ১ম, ০ম, -৫°C", "পাঁচ জিবি, ফোরজি, প্রথম, শূন্য ম, মাইনাস পাঁচ ডিগ্রি সেলসিয়াস"],
    ["৫টি ১০টায় ৫০০টাকা টিভি৪", "পাঁচটি দশটায় পাঁচশো টাকা টিভি চার"],
    ["https://robi.com.bd/5 help2@a.com 3", "https://robi.com.bd/5 help2@a.com তিন"],
    ["আমি ভালো আছি।", "আমি ভালো আছি।"],
  ])("%s", (text, want) => {
    if (typeof want === "string") expect(toSpeech(text)).toBe(want.normalize("NFC"));
    else expect(toSpeech(text)).toMatch(want);
  });
});

describe("spoken and read back", () => {
  const same = (written: string, kind: string, value: string): void => {
    const { values } = fromSpeech(toSpeech(written), { today });
    if (
      values.length !== 1 ||
      values[0]?.kind !== kind ||
      !values[0].sure ||
      values[0].value !== value
    )
      expect.fail(`${written} → ${toSpeech(written)} → ${JSON.stringify(values)}`);
  };
  const two = (n: number): string => String(n).padStart(2, "0");

  it("every minute of the day", () => {
    for (let m = 0; m < 1440; m++) {
      const h = Math.floor(m / 60);
      const clock = `${two(h)}:${two(m % 60)}`;
      same(`${clock} ${h < 12 ? "am" : "pm"}`, "time", clock);
    }
  });
  it("every day for 60 years", () => {
    for (let d = Date.UTC(1980, 0, 1); d < Date.UTC(2040, 0, 1); d += 86_400_000) {
      const iso = new Date(d).toISOString().slice(0, 10);
      same(iso, "date", iso);
    }
  });
  it("amounts and phone numbers", () => {
    for (let n = 0; n < 5000; n++) same(`৳${n}`, "money", String(n));
    for (let i = 0, x = 7; i < 5000; i++) {
      x = (x * 48271) % 2147483647;
      // 1,00,020 is asked about, since it may be 1,20,000.
      if (x % 100 === 0 || Math.floor(x / 100) % 1000 !== 0) same(`৳${x}`, "money", String(x));
      const phone = `01${"3456789"[x % 7]}${String(x % 100_000_000).padStart(8, "0")}`;
      same(phone, "phone", phone);
    }
  });
});

describe("readFigures", () => {
  it("shares the reading of halves and vague amounts", () => {
    expect(readFigures("দেড়শো টাকা")[0]?.value).toBe("150");
    expect(readFigures("সোয়া লাখ টাকা")[0]?.value).toBe("125000");
    expect(readFigures("৳1712345678")[0]).toMatchObject({ value: "1712345678", kind: "money" });
    expect(readFigures("হাজার হাজার টাকা")).toEqual([]);
    expect(readFigures("সাড়ে লাখ টাকা")).toEqual(readFigures("লাখ টাকা"));
  });

  it("leaves a link without http alone", () => {
    expect(toSpeech("robi.com.bd/5 দেখুন")).toBe("robi.com.bd/5 দেখুন");
    expect(toSpeech("bkash.com 5GB")).toContain("bkash.com পাঁচ");
  });
});
