import { describe, expect, it } from "vitest";
import { readSheets, writeSheets, zipFiles } from "../src/office.js";

const enc = new TextEncoder();
const zip = (files: Record<string, string>) =>
  zipFiles(Object.entries(files).map(([name, s]) => ({ name, data: enc.encode(s) })));
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const book = (sheets: string, targets: string[], more: Record<string, string> = {}) =>
  zip({
    "xl/workbook.xml": `<workbook ${NS} ${R}><sheets>${sheets}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${targets
      .map((t, i) => `<Relationship Id="r${i + 1}" Target="${t}"/>`)
      .join("")}</Relationships>`,
    ...more,
  });
const data = (s: string) => `<worksheet ${NS}><sheetData>${s}</sheetData></worksheet>`;

describe("readSheets", () => {
  it("reads every kind of cell, with gaps where Excel has them", async () => {
    const file = await book(
      '<sheet name="Campaign &amp; more" sheetId="1" r:id="r1"/><sheet name="Chart" sheetId="2" r:id="r2"/>',
      ["worksheets/a.xml", "/xl/chartsheets/b.xml"],
      {
        "xl/sharedStrings.xml": `<sst ${NS}><si><t>আপনার বিল</t></si><si><r><t>two </t></r><r><t>runs</t></r><rPh sb="0" eb="1"><t>no</t></rPh></si></sst>`,
        "xl/worksheets/a.xml": data(
          '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>9</v></c></row>' +
            '<row r="3"><c r="A3"><v>8.801712345678E12</v></c><c r="B3"><v>1712345678</v></c>' +
            '<c r="C3" t="inlineStr"><is><t>in</t></is></c><c r="D3" t="b"><v>1</v></c><c r="E3" t="b"><v>0</v></c>' +
            '<c r="F3" t="str"><f>A1</f><v>sum</v></c><c r="G3"/></row>' +
            "<row><c><v>5</v></c><c><v>6</v></c></row>",
        ),
        "xl/chartsheets/b.xml": "<chartsheet/>",
      },
    );
    expect(await readSheets(file)).toEqual([
      {
        name: "Campaign & more",
        rows: [
          ["আপনার বিল", "", "two runs", ""],
          [],
          ["8801712345678", "1712345678", "in", "TRUE", "FALSE", "sum", ""],
          ["5", "6"],
        ],
      },
    ]);
  });

  it("reads a sheet that has no strings, names or relations", async () => {
    const file = await zip({
      "xl/workbook.xml": `<workbook ${NS}><sheets><sheet/></sheets></workbook>`,
    });
    expect(await readSheets(file)).toEqual([]);
    const odd = await book('<sheet r:id="r1"/>', ["worksheets/a.xml"], {
      "xl/worksheets/a.xml": data('<row r="99999999"><c r="A1"><v>1</v></c></row>'),
    });
    expect(await readSheets(odd)).toEqual([{ name: "", rows: [["1"]] }]);
  });

  it("reads CSV", async () => {
    expect(await readSheets(enc.encode('phone,message\n01712345678,"হ্যালো, আপা"\n'))).toEqual([
      {
        name: "CSV",
        rows: [
          ["phone", "message"],
          ["01712345678", "হ্যালো, আপা"],
        ],
      },
    ]);
    const { buffer } = new Uint8Array(enc.encode("a;b"));
    expect((await readSheets(buffer))[0]?.rows).toEqual([["a", "b"]]);
  });

  it("says what is wrong with other files", async () => {
    await expect(readSheets("x" as never)).rejects.toThrow(TypeError);
    await expect(readSheets(new Uint8Array([0xd0, 0xcf, 1]))).rejects.toThrow("old .xls");
    await expect(readSheets(new Uint8Array([0x41, 0xff]))).rejects.toThrow("Save it as .xlsx");
    await expect(readSheets(new Uint8Array([0x41, 0]))).rejects.toThrow("not an Excel or CSV");
    await expect(readSheets(await zip({ "word/document.xml": "<a/>" }))).rejects.toThrow(
      "not an Excel .xlsx",
    );
  });
});

describe("writeSheets", () => {
  it("gives back what it was given", async () => {
    const rows = [
      ["Phone", "Message", "SMS"],
      ["01712345678", '=1+1 <b> "x" & ৳\nline 2', 2],
      ["", "  spaces  ", Number.NaN],
    ];
    const file = await writeSheets([
      { name: "Checked", rows },
      { name: "checked", rows: [] },
      { name: "a/b:c", rows: [["\u0001x"]] },
      { name: "?", rows: [[1]] },
    ]);
    expect(await readSheets(file)).toEqual([
      {
        name: "Checked",
        rows: [
          ["Phone", "Message", "SMS"],
          ["01712345678", '=1+1 <b> "x" & ৳\nline 2', "2"],
          ["", "  spaces  ", "NaN"],
        ],
      },
      { name: "checked 2", rows: [] },
      { name: "a b c", rows: [["x"]] },
      { name: "Sheet", rows: [["1"]] },
    ]);
  });
  it("needs a sheet", async () => {
    await expect(writeSheets([])).rejects.toThrow(RangeError);
  });
});
