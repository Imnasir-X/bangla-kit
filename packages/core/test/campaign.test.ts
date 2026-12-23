import { describe, expect, it } from "vitest";
import {
  checkCampaign,
  guessCampaignColumns,
  readTable,
  writeWorkbook,
  WRONG_NUMBER_REASONS,
} from "../src/campaign.js";
import { pack, writeZip } from "../src/internal/zip.js";

const A = "01700000001";
const B = "01800000002";
const price = { costPerSegment: "0.25" };
// 107 characters: two parts with the ৳ sign, one with Tk.
const bill = (name: string, amount: string): string =>
  `Dear ${name}, your bill of ৳${amount} is due on 25 December. Please pay before the date to avoid a late fee.`;

describe("checkCampaign: numbers", () => {
  it.each([
    ["", "empty"],
    ["  ", "empty"],
    ["8.80171E+12", "cut-by-excel"],
    ["N/A", "letters"],
    ["+919812345678", "foreign"],
    ["00919812345678", "foreign"],
    ["0171234567", "too-short"],
    ["017123456789", "too-long"],
    ["01234567890", "prefix"],
    ["+8801234567890", "prefix"],
  ] as const)("%j is wrong: %s", (number, wrong) => {
    const r = checkCampaign([{ number, message: "Hi" }], price);
    expect(r.rows[0]).toMatchObject({ status: "wrong", wrong, segmentsAfter: 0 });
    expect(r.counts).toEqual({ total: 1, send: 0, wrong: 1, repeat: 0, empty: 0 });
    expect(r.cost).toMatchObject({ before: "0.00", saved: "0.00", savedPercent: "0.0" });
    expect(WRONG_NUMBER_REASONS[wrong]).toBeTruthy();
  });

  it("counts wrong numbers as waste only when the provider charges for them", () => {
    const rows = [
      { number: "123", message: "Hi" },
      { number: A, message: "Hi" },
    ];
    const r = checkCampaign(rows, { ...price, chargeWrongNumbers: true });
    expect(r.cost).toMatchObject({ before: "0.50", after: "0.25", byWrong: "0.25" });
    expect(r.cost.savedPercent).toBe("50.0");
  });

  it("finds a repeat in any way of writing the number", () => {
    const r = checkCampaign(
      [A, "+880 1700-000001", "1700000001", "০১৭০০০০০০০১"].map((number) => ({
        number,
        message: "Hi",
      })),
      price,
    );
    expect(r.rows.map((x) => x.status)).toEqual(["send", "repeat", "repeat", "repeat"]);
    expect(r.rows[3]?.repeatOf).toBe(0);
    expect(r.cost).toMatchObject({ before: "1.00", after: "0.25", byRepeats: "0.75" });
  });

  it("keeps two different messages to one number", () => {
    const r = checkCampaign(
      [
        { number: A, message: "Bill 1" },
        { number: A, message: "Bill 2" },
        { number: B, message: "Bill 1" },
      ],
      price,
    );
    expect(r.counts).toMatchObject({ send: 3, repeat: 0 });
    expect(r.sameNumber).toBe(2);
    expect(r.operators).toEqual({ Grameenphone: 2, Robi: 1 });
  });

  it("does not call the same reminder on another day a repeat", () => {
    const on = (...dates: string[]) =>
      checkCampaign(
        dates.map((date) => ({ number: A, message: "Pay your bill", date })),
        price,
      ).counts.repeat;
    expect(on("2026-10-01 10:00", "2026-11-01 10:00")).toBe(0);
    expect(on("2026-10-01 10:00", "2026-10-01T18:30:05Z")).toBe(1);
    expect(on("1/10/2026 9:05 AM", "1/10/2026, 4:30:10 pm")).toBe(1);
  });

  it("leaves out rows without a message", () => {
    const r = checkCampaign([{ number: A, message: "  " }], price);
    expect(r.rows[0]).toMatchObject({ status: "empty", text: "", segments: 0 });
    expect(r.counts.empty).toBe(1);
    expect(r.groups).toEqual([]);
  });
});

describe("checkCampaign: money", () => {
  it("adds up, with a price for each encoding", () => {
    const r = checkCampaign(
      [
        { number: A, message: bill("Rahim", "1,250") }, // 2 Unicode parts, then 1 English
        { number: A, message: bill("Rahim", "1,250") },
        { number: B, message: "আপনার বিল জমা হয়েছে" },
      ],
      { costPerSegment: { "GSM-7": "0.35", "UCS-2": "0.30" } },
    );
    expect(r.cost).toEqual({
      before: "1.50",
      after: "0.65",
      saved: "0.85",
      savedPercent: "56.7",
      byText: "0.25",
      byRepeats: "0.60",
      byWrong: "0.00",
      bySmallEdits: "0.00",
    });
    expect(r.segments).toEqual({ before: 5, after: 2 });
    expect(r.rows[0]?.text).toContain("Tk 1,250");
  });

  it("refuses a negative price and accepts another provider's limits", () => {
    expect(() => checkCampaign([], { costPerSegment: "-1" })).toThrow(RangeError);
    const r = checkCampaign([{ number: A, message: "a".repeat(20) }], {
      costPerSegment: 1,
      limits: { "GSM-7": { single: 10, multi: 10 } },
    });
    expect(r.cost.before).toBe("2.00");
  });

  it("shows what a small cut by hand would save, outside the total", () => {
    const message = "ক".repeat(73);
    const r = checkCampaign([{ number: A, message }], price);
    expect(r.groups[0]?.smallEdit).toEqual({ rows: 1, units: 3, saving: "0.25" });
    expect(r.cost).toMatchObject({ saved: "0.00", bySmallEdits: "0.25" });
    const strict = checkCampaign([{ number: A, message }], { ...price, smallEdit: 2 });
    expect(strict.groups[0]?.smallEdit).toBeUndefined();
  });
});

describe("checkCampaign: groups", () => {
  const to = (i: number): string => `017${String(i).padStart(8, "0")}`;

  it("puts messages from one template together, biggest saving first", () => {
    const names = ["Rahim Uddin", "Salma", "Md Jamal Hossain", "Tania Akter"];
    const messages = [
      ...names.map((n, i) => bill(n, `${i + 1},250`)),
      ...names.map((_, i) => `Your code is ${4000 + i}. Never share this code with anyone`),
      "Office is closed today",
      "ok",
    ];
    const r = checkCampaign(
      messages.map((message, i) => ({ number: to(i), message })),
      price,
    );
    expect(r.groups.map((g) => g.count)).toEqual([4, 4, 1, 1]);
    expect(r.groups[0]).toMatchObject({
      pattern:
        "Dear {…} your bill of {…} is due on {…} December. Please pay before the date to avoid a late fee.",
      example: messages[0],
      cost: "2.00",
      costAfter: "1.00",
      saved: "1.00",
      changes: [{ code: "taka", from: "৳", to: "Tk", count: 4 }],
    });
    expect(r.groups[0]?.exampleAfter).toBe(r.rows[0]?.text);
    expect(r.groups[1]?.pattern).toBe("Your code is {…} Never share this code with anyone");
  });

  it("marks a difference at the end, and names what keeps a message Unicode", () => {
    const r = checkCampaign(
      ["Thank you for coming, Rahim Uddin 🎉", "Thank you for coming, Salma 🎉 bye"].map(
        (message, i) => ({ number: to(i), message }),
      ),
      price,
    );
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]?.pattern).toBe("Thank you for coming, {…} 🎉 {…}");
    expect(r.groups[0]?.blockers).toEqual(["🎉"]);
  });

  it("keeps messages apart when the words are the same but the order is not", () => {
    const r = checkCampaign(
      ["one two three four five six", "six five four three two one"].map((message, i) => ({
        number: to(i),
        message,
      })),
      price,
    );
    expect(r.groups).toHaveLength(2);
  });
});

describe("guessCampaignColumns", () => {
  it("finds the columns by what is in them", () => {
    const t = [
      ["Sent at", "Name", "To", "Sender", "Text"],
      ["2026-11-01 10:05", "Rahim Uddin", "1700000001", "BRAND", "Your bill is ready to pay"],
      ["2026-11-02 10:05", "Salma Akter", "N/A", "BRAND", "Your bill is ready to pay"],
    ];
    expect(guessCampaignColumns(t)).toEqual({ header: true, number: 2, message: 4, date: 0 });
  });
  it("works without a header, and says when nothing fits", () => {
    expect(guessCampaignColumns([[A], [B]])).toEqual({
      header: false,
      number: 0,
      message: undefined,
      date: undefined,
    });
    expect(guessCampaignColumns([]).number).toBeUndefined();
    expect(guessCampaignColumns([["a", "b"], ["1"]]).number).toBeUndefined();
  });
});

describe("Excel and CSV", () => {
  const utf8 = (s: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(s);
  /** An .xlsx made of the parts that matter. */
  const book = async (parts: Record<string, string>) =>
    writeZip(await Promise.all(Object.entries(parts).map(([n, x]) => pack(n, utf8(x)))));
  const workbook = (inner: string): string =>
    `<x:workbook xmlns:x="m" xmlns:r="r">${inner}</x:workbook>`;
  const sheet = (rows: string): string => `<worksheet><sheetData>${rows}</sheetData></worksheet>`;

  it("reads back what it writes", async () => {
    const rows = [
      ["Number", "Message", "SMS"],
      [A, 'ক <b> & "x"\nline 2  ', 2],
      ["=1+1", "\u0001ok", Number.NaN],
    ];
    const bytes = await writeWorkbook([
      { name: "Send/now?", rows, widths: [16, 60] },
      { name: "Problems", rows: [Array.from({ length: 28 }, (_, i) => `c${i}`)] },
    ]);
    expect(await readTable(bytes)).toEqual([
      ["Number", "Message", "SMS"],
      [A, 'ক <b> & "x"\nline 2  ', "2"],
      ["=1+1", "ok", "NaN"],
    ]);
    expect(await writeWorkbook([{ name: "a", rows }])).toEqual(
      await writeWorkbook([{ name: "a", rows }]),
    );
  });

  it("reads numbers, dates, shared strings and gaps as Excel stores them", async () => {
    const bytes = await book({
      "xl/workbook.xml": workbook(
        '<x:sheets><x:sheet name="old" state="hidden" r:id="a"/><x:sheet name="list" r:id="b"/></x:sheets>',
      ),
      "xl/_rels/workbook.xml.rels":
        '<Relationships><Relationship Id="b" Target="/xl/worksheets/two.xml"/></Relationships>',
      "xl/sharedStrings.xml":
        "<sst><si><t>Mobile</t></si><si><r><t>আপনার </t></r><r><t>বিল_x000D_</t></r><rPh><t>no</t></rPh></si></sst>",
      "xl/styles.xml":
        '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="dd/mm/yy hh:mm"/><numFmt numFmtId="171" formatCode="0 &quot;days&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/><xf numFmtId="171"/></cellXfs></styleSheet>',
      "xl/worksheets/two.xml": sheet(
        '<row><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c t="s"><v>9</v></c></row>' +
          '<row><c r="A2"><v>8.801712345678E12</v></c><c r="B2" s="1"><v>46327</v></c><c r="C2" s="2"><v>46327.5</v></c><c r="D2" s="3"><v>3.5</v></c></row>' +
          '<row><c r="A3"/></row>' +
          '<row><c r="A4" t="e"><v>#N/A</v></c><c r="B4" t="str"><v>a &amp; b</v></c><c r="C4" s="1"><v>1e12</v></c></row>',
      ),
    });
    expect(await readTable(bytes)).toEqual([
      ["Mobile", "", "আপনার বিল\n", ""],
      ["8801712345678", "2026-11-01", "2026-11-01 12:00:00", "3.5"],
      ["", "a & b", "1000000000000"],
    ]);
  });

  it("reads the 1904 calendar, and a file with only a hidden sheet and no styles", async () => {
    const bytes = await book({
      "xl/workbook.xml": workbook(
        '<x:workbookPr date1904="1"/><x:sheets><x:sheet name="s" state="hidden" r:id="z"/></x:sheets>',
      ),
      "xl/styles.xml": '<styleSheet><cellXfs><xf numFmtId="14"/></cellXfs></styleSheet>',
      "xl/worksheets/sheet1.xml": sheet('<row><c r="A1"><v>44865</v></c></row>'),
    });
    expect(await readTable(bytes)).toEqual([["2026-11-01"]]);
  });

  it("says what is wrong with a file it cannot read", async () => {
    await expect(readTable(await book({ "word/document.xml": "<a/>" }))).rejects.toThrow(
      "not an Excel file",
    );
    await expect(readTable(await book({ "xl/workbook.xml": workbook("") }))).rejects.toThrow(
      "no sheet",
    );
    await expect(readTable(new Uint8Array([0xd0, 0xcf, 0x11]))).rejects.toThrow("save it as .xlsx");
    await expect(readTable(new Uint8Array([0x41, 0xe0, 0x41]))).rejects.toThrow("not in UTF-8");
    await expect(readTable(new Uint8Array([0x41, 0]))).rejects.toThrow("not an Excel or CSV");
  });

  it("reads CSV, also as the Unicode text that Excel saves", async () => {
    expect(await readTable(utf8("\uFEFFa,b\r\n,\r\n০১৭,x\r\n"))).toEqual([
      ["a", "b"],
      ["০১৭", "x"],
    ]);
    const utf16 = new Uint8Array(
      new Uint16Array([..."\uFEFFa\tখ"].map((c) => c.charCodeAt(0))).buffer,
    );
    expect(await readTable(utf16)).toEqual([["a", "খ"]]);
  });
});
