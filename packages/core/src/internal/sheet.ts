import { parseCsv } from "./csv.js";
import { pack, readZip, unpack, writeZip } from "./zip.js";
import { attr, children, escapeXml, parseXml, textOf, unescapeXml } from "./xml.js";
import type { El } from "./xml.js";

/** Dates built into Excel, by number. */
const isDateFormat = (id: number): boolean =>
  (id >= 14 && id <= 22) ||
  (id >= 45 && id <= 47) ||
  (id >= 27 && id <= 36) ||
  (id >= 50 && id <= 58);

const local = (tag: string): string => tag.slice(tag.indexOf(":") + 1);
const kids = (el: El | undefined, tag: string): El[] =>
  children(el).filter((k) => local(k.tag) === tag);

/** The text of a cell. Reading aids above Japanese text (rPh) are left out. */
function cellText(el: El): string {
  const parts =
    kids(el, "t").length > 0 ? kids(el, "t") : kids(el, "r").flatMap((r) => kids(r, "t"));
  return parts
    .map(textOf)
    .join("")
    .replace(/_x([0-9A-F]{4})_/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\r\n?/g, "\n");
}

function dateText(serial: number, from1904: boolean): string {
  const ms = Math.round((serial + (from1904 ? 1462 : 0) - 25569) * 86400) * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(serial);
  const iso = d.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
}

async function readXlsx(bytes: Uint8Array<ArrayBuffer>): Promise<string[][]> {
  const entries = readZip(bytes);
  const load = async (name: string): Promise<El | undefined> => {
    const e = entries.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!e) return undefined;
    const text = new TextDecoder("utf-8").decode(await unpack(e)).replace(/^\uFEFF/, "");
    return children(parseXml(text))[0];
  };
  const book = await load("xl/workbook.xml");
  if (!book) throw new Error("This is not an Excel file (.xlsx)");
  const from1904 = /^(1|true)$/.test(attr(kids(book, "workbookPr")[0], "date1904") ?? "");
  // The first sheet that can be seen.
  const sheets = kids(kids(book, "sheets")[0], "sheet");
  const sheet = sheets.find((s) => (attr(s, "state") ?? "visible") === "visible") ?? sheets[0];
  const id = sheet?.attrs.find(([k]) => k !== "id" && local(k) === "id")?.[1];
  const rel = kids(await load("xl/_rels/workbook.xml.rels"), "Relationship").find(
    (r) => attr(r, "Id") === id,
  );
  const target = attr(rel, "Target") ?? "worksheets/sheet1.xml";
  const data = await load(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!data) throw new Error("This Excel file has no sheet that can be read");

  const strings = kids(await load("xl/sharedStrings.xml"), "si").map(cellText);
  const styles = await load("xl/styles.xml");
  const custom = new Map(
    kids(kids(styles, "numFmts")[0], "numFmt").map((f) => [
      Number(attr(f, "numFmtId")),
      // Quoted words, colours and escaped letters are not part of a date.
      /[dmyhs]/i.test(
        unescapeXml(attr(f, "formatCode") ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""),
      ),
    ]),
  );
  const isDate = kids(kids(styles, "cellXfs")[0], "xf").map((x) => {
    const f = Number(attr(x, "numFmtId"));
    return custom.get(f) ?? isDateFormat(f);
  });

  const rows: string[][] = [];
  for (const r of kids(kids(data, "sheetData")[0], "row")) {
    const row: string[] = [];
    let col = 0;
    for (const c of kids(r, "c")) {
      const ref = /^[A-Z]+/.exec(attr(c, "r") ?? "")?.[0];
      if (ref) col = [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
      const type = attr(c, "t") ?? "n";
      const v = kids(c, "v")[0];
      const raw = v ? unescapeXml(textOf(v)) : "";
      let text = raw;
      if (type === "s") text = strings[Number(raw)] ?? "";
      else if (type === "inlineStr") text = kids(c, "is").map(cellText).join("");
      else if (type === "e") text = "";
      else if (type === "n" && raw !== "") {
        const n = Number(raw);
        text = isDate[Number(attr(c, "s") ?? 0)] ? dateText(n, from1904) : plain(n);
      }
      while (row.length < col) row.push("");
      row[col++] = text;
    }
    if (row.some((t) => t.trim() !== "")) rows.push(row);
  }
  return rows;
}

/** 8801712345678 and not 8.801712345678E+12. */
const plain = (n: number): string =>
  Number.isInteger(n) && Math.abs(n) < 1e21 ? BigInt(n).toString() : String(n);

/**
 * Read the first sheet of an Excel file (.xlsx), or a CSV file, as rows of text. Empty rows are left
 * out. Phone numbers that Excel stored as numbers keep every digit.
 */
export async function readTable(file: ArrayBuffer | Uint8Array): Promise<string[][]> {
  const bytes = new Uint8Array(file);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new Error("This is an old .xls file. Open it in Excel and save it as .xlsx first");
  let text: string;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("This text is not in UTF-8. In Excel, save it as .xlsx or as CSV UTF-8");
    }
  }
  if (text.includes("\u0000")) throw new Error("This is not an Excel or CSV file");
  return parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
}

export interface SheetData {
  name: string;
  /** Text stays text, so 01712345678 keeps its zero. The first row is the header. */
  rows: readonly (readonly (string | number)[])[];
  /** Width of each column in characters. */
  widths?: readonly number[];
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const columnName = (n: number): string =>
  n < 26
    ? String.fromCharCode(65 + n)
    : columnName(Math.floor(n / 26) - 1) + String.fromCharCode(65 + (n % 26));

/** Write a small Excel file (.xlsx). The same input always gives the same file. */
export async function writeWorkbook(
  sheets: readonly SheetData[],
): Promise<Uint8Array<ArrayBuffer>> {
  const cell = (v: string | number, ref: string, bold: boolean): string => {
    if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
    // XML cannot hold control characters, and Excel holds 32,767 characters in a cell.
    // eslint-disable-next-line no-control-regex
    const text = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
    return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ""}><is><t xml:space="preserve">${escapeXml(
      text.slice(0, 32767),
    )}</t></is></c>`;
  };
  const parts: [string, string][] = [
    [
      "[Content_Types].xml",
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets
        .map(
          (s, i) =>
            `<sheet name="${escapeXml(s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31)).replace(/"/g, "&quot;")}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join("")}</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join(
          "",
        )}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    ...sheets.map((s, i): [string, string] => {
      const cols = (s.widths ?? [])
        .map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`)
        .join("");
      const rows = s.rows
        .map(
          (r, y) =>
            `<row r="${y + 1}">${r.map((v, x) => cell(v, columnName(x) + (y + 1), y === 0)).join("")}</row>`,
        )
        .join("");
      return [
        `xl/worksheets/sheet${i + 1}.xml`,
        `<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols && `<cols>${cols}</cols>`}<sheetData>${rows}</sheetData></worksheet>`,
      ];
    }),
  ];
  const encoder = new TextEncoder();
  return writeZip(
    await Promise.all(parts.map(([name, xml]) => pack(name, encoder.encode(HEAD + xml)))),
  );
}
