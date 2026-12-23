import { describe, expect, it } from "vitest";
import { checkAnswer, hideDetails, readFigures, restoreDetails } from "../src/guard.js";
import fixture from "./fixtures/guard.json" with { type: "json" };

/** "call ⟦PHONE:017…⟧" is a text with its private parts marked. */
const unmark = (marked: string) => ({
  text: marked.replace(/⟦\w+:(.*?)⟧/g, "$1"),
  want: [...marked.matchAll(/⟦(\w+):(.*?)⟧/g)].map((m) => ({ kind: m[1], value: m[2] })),
});

describe("hideDetails", () => {
  it.each(fixture.hide.filter((h) => !h.includes("amar ta")))("%s", (marked) => {
    const { text, want } = unmark(marked);
    const r = hideDetails(text);
    expect(r.found.map(({ kind, value }) => ({ kind, value }))).toEqual(want);
    expect(restoreDetails(r.text, r.found)).toEqual({ text, missing: [], unknown: [] });
  });

  it("gives one number one label, however it is written", () => {
    const r = hideDetails("01712345678, +880 (1712) 345678, ০১৭১২-৩৪৫৬৭৮ and 01812345678");
    expect(r.text).toBe("[PHONE_1], [PHONE_1], [PHONE_1] and [PHONE_2]");
  });

  it("keeps the labels in a conversation, and does not reuse one that is in the text", () => {
    const first = hideDetails("amar number 01712345678");
    const next = hideDetails("[PHONE_2] na, 01812345678 ar 01712345678", { found: first.found });
    expect(next.text).toBe("[PHONE_2] na, [PHONE_3] ar [PHONE_1]");
    expect(next.found).toHaveLength(2);
  });

  it("hides the names you give, in both scripts", () => {
    const r = hideDetails("রহিম উদ্দিন বলেছেন, Rohim Uddin er bill. Salma o ase.", {
      names: ["Rahim Uddin", "Al"],
    });
    expect(r.text).toBe("[NAME_1] বলেছেন, [NAME_1] er bill. Salma o ase.");
    expect(r.found).toHaveLength(1);
  });

  it("can keep a kind, and hides a long number it cannot name", () => {
    expect(hideDetails("mail a@b.com, 01712345678", { keep: ["EMAIL"] }).text).toBe(
      "mail a@b.com, [PHONE_1]",
    );
    expect(hideDetails("dekhen 7788990011223").text).toBe("dekhen [NUMBER_1]");
    expect(hideDetails("dekhen 1712345678").text).toBe("dekhen [PHONE_1]");
    expect(hideDetails("dekhen 017123456789").text).toBe("dekhen [ACCOUNT_1]");
    expect(hideDetails("account 4111 1111 1111 1111").text).toBe("account [CARD_1]");
    expect(hideDetails("500 1200 7788990011 3000").text).toBe("500 1200 [NUMBER_1] 3000");
    expect(hideDetails("1234567890 amar nid").text).toBe("[NID_1] amar nid");
  });

  it.each([
    ["OTP 123 456", "OTP [CODE_1]"],
    ["otp is 123-456 ok", "otp is [CODE_1] ok"],
    ["pin 1234 5000 taka", "pin [CODE_1] 5000 taka"],
    ["4111111111111111 taka", "[CARD_1] taka"],
    ["01712–345678, 01712/345679, ০১৭১২,৩৪৫,৬৭৭", "[PHONE_1], [PHONE_2], [PHONE_3]"],
    ["account 1234–5678–901", "account [ACCOUNT_1]"],
    ["আমার পাসওয়ার্ড abc123", "আমার পাসওয়ার্ড [CODE_1]"],
    ["password bhule gesi, password 2 bar dilam", "password bhule gesi, password 2 bar dilam"],
    ["01712345678,01812345678/500", "[PHONE_1],[PHONE_2]/500"],
    ["500, 1200, 3000, 4500 taka", "500, 1200, 3000, 4500 taka"],
  ])("leaves no half of a number: %s", (text, want) => {
    expect(hideDetails(text).text).toBe(want);
  });

  it("is quick on a long text, and refuses what is not text", () => {
    const start = performance.now();
    hideDetails("1 (2) - ".repeat(20_000) + "a@".repeat(20_000) + "0".repeat(50_000));
    expect(performance.now() - start).toBeLessThan(3000);
    expect(() => hideDetails(5 as unknown as string)).toThrow(TypeError);
  });
});

describe("restoreDetails", () => {
  const { found } = hideDetails("01712345678 and 01812345678");
  it("accepts labels that the AI changed a little", () => {
    expect(restoreDetails("[phone_1] [PHONE_২] PHONE_1 \\[PHONE\\_2\\]", found).text).toBe(
      "01712345678 01812345678 01712345678 01812345678",
    );
  });
  it("says which labels are gone and which were made up", () => {
    expect(restoreDetails("[PHONE_1] or [PHONE_7]", found)).toEqual({
      text: "01712345678 or [PHONE_7]",
      missing: ["[PHONE_2]"],
      unknown: ["[PHONE_7]"],
    });
    expect(restoreDetails("no labels", []).text).toBe("no labels");
    // A kind that was never hidden is made up too.
    expect(restoreDetails("NID [NID_1], NAME_2", found).unknown).toEqual(["[NID_1]", "[NAME_2]"]);
    expect(restoreDetails("[EMAIL_1]", []).unknown).toEqual(["[EMAIL_1]"]);
  });
});

describe("checkAnswer", () => {
  it.each(fixture.check.map((c) => [c.verdict, c.source, c.answer] as const))(
    "%s: %s -> %s",
    (verdict, source, answer) => {
      expect(checkAnswer(source, answer).ok).toBe(verdict === "ok");
    },
  );

  it("compares every decimal place", () => {
    expect(checkAnswer("rate 1.0000001%", "rate 1.0000004%").ok).toBe(false);
    expect(checkAnswer("rate 1.00000010%", "rate 1.0000001%").ok).toBe(true);
    expect(readFigures("0.0000001234 and সাড়ে তিন টাকা").map((f) => f.value)).toEqual([
      "0.0000001234",
      "3.5",
    ]);
  });

  it("shows the nearest figure, and a number used for something else", () => {
    expect(checkAnswer("Bill ৳1,250, fee ৳50", "বিল এক হাজার পাঁচশত টাকা").figures).toEqual([
      {
        text: "এক হাজার পাঁচশত",
        value: "1500",
        kind: "money",
        status: "not-found",
        nearest: { text: "1,250", value: "1250", kind: "money" },
      },
    ]);
    expect(checkAnswer("15% off", "15 taka off").figures[0]?.status).toBe("other-meaning");
    expect(checkAnswer("Due 1 May 2026", "Due 2 May").figures[0]?.nearest?.value).toBe(
      "2026-05-01",
    );
  });
});

describe("readFigures", () => {
  const values = (t: string): string[] => readFigures(t).map((f) => f.value);
  it.each([
    ["পৌনে দুই লাখ টাকা, সোয়া তিন কোটি টাকা", ["175000", "32500000"]],
    ["দুই লাখ পঞ্চাশ হাজার, এক হাজার কোটি টাকা", ["250000", "10000000000"]],
    ["বারো দশমিক পাঁচ শতাংশ, twelve point zero five percent", ["12.5", "12.05"]],
    ["twenty five thousand three hundred and forty two taka", ["25342"]],
    ["one hundred twenty thousand taka", ["120000"]],
    ["দুইশত টাকা, হাজার টাকা, এক টাকা", ["200", "1000", "1"]],
    ["হাজার হাজার মানুষ এক দিন নয় বলেছে", []],
    ["12/25/2026, 2026-13-01, 31/12/26", ["2026-12-25", "2026", "13", "1", "2026-12-31"]],
    ["01712345678, 1234567890123, 5000000000 taka", ["01712345678", "1234567890123", "5000000000"]],
    ["5 lakh 20 crore", ["500000", "200000000"]],
    ["সাড়ে, দশমিক পাঁচ, two and", []],
    ["দশমিক, পাঁচ দশমিক টাকা", []],
  ])("%s", (text, want) => {
    expect(values(text)).toEqual(want);
  });
  it("refuses what is not text", () => {
    expect(() => readFigures(5 as unknown as string)).toThrow(TypeError);
  });
});
