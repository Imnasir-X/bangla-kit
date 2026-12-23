import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { convertOffice, isBijoyFont, officeMimeType, zipFiles } from "../src/office.js";
import { parseXml, writeXml, textOf } from "../src/internal/xml.js";
import { pack, readZip, unpack } from "../src/internal/zip.js";

const enc = new TextEncoder();
const zip = (files: Record<string, string>) =>
  zipFiles(Object.entries(files).map(([name, s]) => ({ name, data: enc.encode(s) })));
async function part(file: Uint8Array<ArrayBuffer>, name: string): Promise<string> {
  const e = readZip(file).find((x) => x.name === name);
  if (!e) throw new Error(`no ${name}`);
  return new TextDecoder().decode(await unpack(e));
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const body = (s: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<w:document ${W}><w:body>${s}</w:body></w:document>`;
const mj = '<w:rFonts w:ascii="SutonnyMJ" w:hAnsi="SutonnyMJ"/>';
const run = (text: string, rPr = "") =>
  `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t>${text}</w:t></w:r>`;
const word = (s: string, more: Record<string, string> = {}) =>
  zip({ "word/document.xml": body(s), ...more });
const styles = (s: string) => ({ "word/styles.xml": `<w:styles ${W}>${s}</w:styles>` });

describe("Bijoy fonts", () => {
  it("knows which fonts are Bijoy", () => {
    expect(isBijoyFont("SutonnyMJ")).toBe(true);
    expect(isBijoyFont(" SulekhaMJ ")).toBe(true);
    expect(isBijoyFont("SutonnyOMJ")).toBe(false);
    expect(isBijoyFont("Arial")).toBe(false);
  });
  it("knows the media types", () => {
    expect(officeMimeType("xlsx")).toContain("spreadsheetml");
  });
});

describe("Word", () => {
  it("changes Bijoy runs only, and leaves every other byte of the XML alone", async () => {
    const english = `<w:p w:rsid='a "b"'><!-- note -->${run("Avgvi &amp; more", '<w:rFonts w:ascii="Arial"/>')}</w:p>`;
    const r = await convertOffice(await word(`<w:p>${run("Avgvi †mvbvi", mj)}</w:p>${english}`));
    expect(r).toMatchObject({ kind: "docx", words: 2, fonts: ["SutonnyMJ"], check: [], notes: [] });
    expect(r.text).toBe("আমার সোনার\nAvgvi & more");
    const xml = await part(r.file, "word/document.xml");
    expect(xml).toContain(english.replace(`'a "b"'`, '"a &quot;b&quot;"'));
    expect(xml).toContain(
      '<w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:cs="Nirmala UI"/>',
    );
  });

  it("returns identical parts when there is nothing to convert", async () => {
    const input = await word(`<w:p>${run("Hello")}</w:p>`);
    const r = await convertOffice(input.buffer);
    expect(r.words).toBe(0);
    expect(r.file).toEqual(input);
  });

  it("converts a word that is split over runs as one word", async () => {
    const r = await convertOffice(
      await word(`<w:p>${run("Avgvi †", mj)}${run("mvbvi evsjv", `${mj}<w:b/>`)}</w:p>`),
    );
    expect(r.text).toBe("আমার সোনার বাংলা");
    expect(await part(r.file, "word/document.xml")).toContain("আমার সোনার</w:t>");
  });

  it("does not join words across a tab or an English run", async () => {
    const r = await convertOffice(
      await word(
        `<w:p><w:r><w:rPr>${mj}</w:rPr><w:t>evsjv</w:t><w:tab/><w:t>evsjv</w:t><w:br/></w:r>${run("x")}${run("evsjv", mj)}</w:p>`,
      ),
    );
    expect(r.text).toBe("বাংলা\tবাংলা\nxবাংলা");
  });

  it("finds the font through character, paragraph, parent and default styles", async () => {
    const st = (id: string, font: string, extra = "", type = "paragraph") =>
      `<w:style w:type="${type}" w:styleId="${id}">${extra}<w:rPr>${font}<w:sz w:val="40"/></w:rPr></w:style>`;
    const s = styles(
      `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/></w:rPr></w:rPrDefault></w:docDefaults>` +
        `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"/>` +
        st("Base", mj) +
        st("Sub", "<w:i/>", '<w:basedOn w:val="Base"/>') +
        st("Loop", "", '<w:basedOn w:val="Loop"/>') +
        st("Char", mj, "", "character"),
    );
    const p = (style: string, r: string) =>
      `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${r}</w:p>`;
    const r = await convertOffice(
      await word(
        p("Sub", run("evsjv")) +
          p("Loop", run("evsjv")) +
          `<w:p>${run("evsjv", '<w:rStyle w:val="Char"/>')}${run("evsjv")}</w:p>`,
        s,
      ),
    );
    expect(r.text).toBe("বাংলা\nevsjv\nবাংলাevsjv");
    const xml = await part(r.file, "word/document.xml");
    // Size and italic move to the twins that Word reads for Bangla.
    expect(xml).toMatch(/<w:iCs\/><w:szCs w:val="40"\/>/);
    expect(await part(r.file, "word/styles.xml")).not.toContain("SutonnyMJ");
  });

  it("treats the default font of the document as Bijoy when it is", async () => {
    const r = await convertOffice(
      await word(
        `<w:p>${run("evsjv")}</w:p>`,
        styles(`<w:docDefaults><w:rPrDefault><w:rPr>${mj}</w:rPr></w:rPrDefault></w:docDefaults>`),
      ),
    );
    expect(r.text).toBe("বাংলা");
  });

  it("converts headers, notes, tracked deletions, symbols and list numbers", async () => {
    const lvl = (text: string, font = mj) =>
      `<w:lvl><w:lvlText w:val="${text}"/><w:rPr>${font}</w:rPr></w:lvl>`;
    const r = await convertOffice(
      await word(
        `<w:p><w:del>${run("evsjv", mj).replace(/w:t>/g, "w:delText>")}</w:del>` +
          `<w:r><w:rPr>${mj}</w:rPr><w:sym w:font="SutonnyMJ" w:char="F065"/></w:r>${run("vsjv", mj)}` +
          `<w:r><w:rPr>${mj}</w:rPr><w:sym w:font="SutonnyMJ" w:char="0001"/><w:sym w:font="Wingdings" w:char="F0FC"/></w:r></w:p>`,
        {
          "word/header1.xml": `<w:hdr ${W}><w:p>${run("evsjv", mj)}</w:p></w:hdr>`,
          "word/numbering.xml": `<w:numbering ${W}><w:abstractNum>${lvl("%1|")}${lvl("K")}${lvl("%2.", "")}<w:rPr>${mj}</w:rPr></w:abstractNum></w:numbering>`,
        },
      ),
    );
    expect(await part(r.file, "word/header1.xml")).toContain("বাংলা");
    const doc = await part(r.file, "word/document.xml");
    expect(doc).toMatch(/<w:delText[^>]*>বাংলা<\/w:delText>/);
    expect(r.text).toBe("বাংলা");
    expect(doc).toContain("Wingdings");
    expect(await part(r.file, "word/numbering.xml")).toContain('w:val="%1।"');
    expect(r.notes).toEqual([
      { code: "symbols", count: 1 },
      { code: "list-numbers", count: 1 },
    ]);
  });

  it("reads symbols in the Windows-1252 range", async () => {
    const r = await convertOffice(
      await word(
        `<w:p><w:r><w:rPr>${mj}</w:rPr><w:sym w:font="SutonnyMJ" w:char="F086"/><w:t>mvbvi</w:t></w:r></w:p>`,
      ),
    );
    expect(r.text).toBe("সোনার");
  });

  it("lists words that may be wrong, and leaves Unicode in a Bijoy font alone", async () => {
    const r = await convertOffice(
      await word(`<w:p>${run("evsjv x\u20ACx", mj)}</w:p><w:p>${run("বাংলা", mj)}</w:p>`),
    );
    expect(r.check).toHaveLength(1);
    expect(r.text.endsWith("\nবাংলা")).toBe(true);
  });

  it("takes other font names and another output font", async () => {
    const f = mj.replace(/SutonnyMJ/g, "My Bijoy");
    const input = await word(`<w:p>${run("evsjv", f)}</w:p>`);
    expect((await convertOffice(input)).words).toBe(0);
    const r = await convertOffice(input, { bijoyFonts: ["my bijoy "], font: 'Nikosh "A" & <B>' });
    expect(r.words).toBe(1);
    expect(await part(r.file, "word/document.xml")).toContain(
      'w:ascii="Nikosh &quot;A&quot; &amp; &lt;B&gt;"',
    );
  });
});

const X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
describe("Excel", () => {
  const book = (sheet: string, strings: string, more: Record<string, string> = {}) =>
    zip({
      "xl/workbook.xml": `<workbook ${X}/>`,
      "xl/styles.xml": `<styleSheet ${X}><fonts><font><name val="Calibri"/></font><font><name val="SutonnyMJ"/></font></fonts><cellXfs><xf fontId="0"/><xf fontId="1"/></cellXfs></styleSheet>`,
      "xl/sharedStrings.xml": `<sst ${X} count="9" uniqueCount="3">${strings}</sst>`,
      "xl/worksheets/sheet1.xml": `<worksheet ${X}><sheetData>${sheet}</sheetData></worksheet>`,
      ...more,
    });
  const c = (r: string, s: number, v: string, t = "s") => `<c r="${r}" s="${s}" t="${t}">${v}</c>`;
  const v = (n: number | string) => `<v>${n}</v>`;

  it("gives a string used by a Bijoy cell and an English cell two versions", async () => {
    const r = await convertOffice(
      await book(
        `<row>${c("A1", 1, v(0))}${c("B1", 0, v(0))}</row><row>${c("A2", 1, v(1))}${c("B2", 0, v(2))}</row>`,
        "<si><t>evsjv</t></si><si><t>bvg</t></si><si><t>Dhaka</t></si>",
      ),
    );
    expect(r.kind).toBe("xlsx");
    expect(r.text).toBe("বাংলা\tevsjv\nনাম\tDhaka");
    const sst = await part(r.file, "xl/sharedStrings.xml");
    expect(sst).toContain('uniqueCount="4"');
    expect(sst).not.toContain("bvg");
    expect(await part(r.file, "xl/worksheets/sheet1.xml")).toContain(c("A1", 1, v(3)));
    expect(await part(r.file, "xl/styles.xml")).toContain('<name val="Nirmala UI"/>');
  });

  it("follows the font of each piece of rich text", async () => {
    const rich = (f: string, t: string) => `<r><rPr><rFont val="${f}"/></rPr><t>${t}</t></r>`;
    const r = await convertOffice(
      await book(
        `<row>${c("A1", 0, v(0))}${c("B1", 1, v(0))}</row>`,
        `<si>${rich("SutonnyMJ", "evs")}${rich("SutonnyMJ", "jv")}${rich("Arial", " evsjv ")}<r><t>bvg</t></r><phoneticPr/></si>`,
      ),
    );
    expect(r.text).toBe("বাংলা evsjv bvg\tবাংলা evsjv নাম");
  });

  it("converts inline strings, formula results and notes, and reports numbers and quoted text", async () => {
    const r = await convertOffice(
      await book(
        `<row>${c("A1", 1, "<is><t>evsjv</t></is>", "inlineStr")}${c("B1", 1, `<f>IF(A1="evsjv",A1,"")</f>${v("evsjv")}`, "str")}${c("C1", 1, v(125), "n")}<c r="D1"/>${c("E1", 0, "<is><t>x</t></is>", "inlineStr")}</row>`,
        "",
        {
          "xl/comments1.xml": `<comments ${X}><commentList><comment><text><r><rPr><rFont val="SutonnyMJ"/></rPr><t>evsjv</t></r></text></comment></commentList></comments>`,
          "xl/drawings/drawing1.xml": `<xdr:wsDr xmlns:xdr="x" ${A}><xdr:txBody><a:p><a:r><a:rPr><a:latin typeface="SutonnyMJ"/></a:rPr><a:t>evsjv</a:t></a:r></a:p></xdr:txBody></xdr:wsDr>`,
          "xl/drawings/drawing2.xml": `<xdr:wsDr xmlns:xdr="x" ${A}/>`,
        },
      ),
    );
    expect(r.text).toBe("বাংলা\tবাংলা\t125\t\tx\nবাংলা");
    expect(await part(r.file, "xl/comments1.xml")).toContain("বাংলা");
    expect(r.notes).toEqual([
      { code: "numbers", count: 1 },
      { code: "formula-text", count: 1 },
    ]);
  });

  it("keeps table column names equal to their header cells, in formulas too", async () => {
    const r = await convertOffice(
      await book(
        `<row>${c("Z1", 1, v(0))}${c("AA1", 0, v(1))}</row><row><c r="Z2"><f>SUM(T1[bvg])</f></c><c r="AA2"><f>1+1</f></c></row>` +
          `</sheetData><headerFooter><oddHeader>&amp;L&amp;"SutonnyMJ,Bold"&amp;14evsjv &amp;P&amp;Revsjv&amp;"Arial,Regular"x</oddHeader><oddFooter>Page</oddFooter></headerFooter><sheetData>`,
        "<si><t>bvg</t></si><si><t>Amount</t></si>",
        {
          "xl/worksheets/_rels/sheet1.xml.rels": `<Relationships xmlns="r"><Relationship Type="http://x/table" Target="../tables/table1.xml"/><Relationship Type="http://x/table" Target="../tables/none.xml"/><Relationship Type="http://x/drawing" Target="d"/></Relationships>`,
          "xl/tables/table1.xml": `<table ${X} ref="Z1:AA2"><tableColumns><tableColumn name="bvg"/><tableColumn name="Amount"/></tableColumns></table>`,
        },
      ),
    );
    expect(await part(r.file, "xl/tables/table1.xml")).toContain(
      '<tableColumn name="নাম"/><tableColumn name="Amount"/>',
    );
    const sheet = await part(r.file, "xl/worksheets/sheet1.xml");
    expect(sheet).toContain("<f>SUM(T1[নাম])</f>");
    expect(sheet).toContain(
      "&amp;L&amp;&quot;Nirmala UI,Bold&quot;&amp;14বাংলা &amp;P&amp;Revsjv&amp;&quot;Arial,Regular&quot;x",
    );
  });

  it("refuses a workbook without styles", async () => {
    await expect(convertOffice(await zip({ "xl/workbook.xml": "<workbook/>" }))).rejects.toThrow(
      "cannot be read",
    );
  });
});

describe("PowerPoint", () => {
  const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const slide = (s: string) => `<p:sld xmlns:p="${P}" ${A}><p:txBody>${s}</p:txBody></p:sld>`;
  const deck = (files: Record<string, string>) => zip({ "ppt/presentation.xml": "<x/>", ...files });

  it("follows run, list and theme fonts", async () => {
    const r = await convertOffice(
      await deck({
        "ppt/theme/theme1.xml": `<a:theme ${A}><a:minorFont><a:latin typeface="SutonnyMJ"/></a:minorFont></a:theme>`,
        "ppt/slides/slide10.xml": slide("<a:p><a:r><a:t>bvg</a:t></a:r></a:p>"),
        "ppt/slides/slide2.xml": slide(
          `<a:lstStyle><a:lvl2pPr><a:defRPr><a:latin typeface="SulekhaMJ" pitchFamily="2"/></a:defRPr></a:lvl2pPr></a:lstStyle>` +
            `<a:p><a:pPr lvl="1"/><a:r><a:rPr><a:solidFill/><a:hlinkClick/></a:rPr><a:t>evsjv</a:t></a:r><a:br/><a:r><a:rPr><a:latin typeface="Arial"/></a:rPr><a:t>evsjv</a:t></a:r><a:r/><a:r><a:t></a:t></a:r></a:p>`,
        ),
        "ppt/slideLayouts/slideLayout1.xml": slide(""),
      }),
    );
    expect(r.kind).toBe("pptx");
    expect(r.text).toBe("বাংলা\nevsjv\n\nনাম");
    expect(await part(r.file, "ppt/slides/slide2.xml")).toContain(
      '<a:solidFill/><a:latin typeface="Nirmala UI"/><a:cs typeface="Nirmala UI"/><a:hlinkClick/>',
    );
    expect(await part(r.file, "ppt/slides/slide10.xml")).toContain(
      '<a:r><a:rPr><a:latin typeface="Nirmala UI"/><a:cs typeface="Nirmala UI"/></a:rPr><a:t>নাম</a:t></a:r>',
    );
  });
});

describe("files that cannot be converted", () => {
  it("says what is wrong", async () => {
    const bad = (x: unknown) => convertOffice(x as Uint8Array);
    await expect(bad("x")).rejects.toThrow(TypeError);
    await expect(bad(enc.encode("not a zip file at all, only some text"))).rejects.toThrow(
      "not an Office file",
    );
    await expect(bad(new Uint8Array(5))).rejects.toThrow("not an Office file");
    await expect(bad(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toThrow("old .doc");
    await expect(bad(await zip({ "a.txt": "x" }))).rejects.toThrow("not a .docx");
    await expect(bad(await zip({ "word/document.xml": "<x/>" }))).rejects.toThrow("cannot be read");
    for (const xml of ["<a><b></a>", "<a", "<a>", "</a>", "<!DOCTYPE x><a/>", "<!-- x"])
      await expect(bad(await zip({ "word/document.xml": xml }))).rejects.toThrow("damaged");
  });

  it("refuses damaged, encrypted and oversized archives", async () => {
    const good = await zip({ "word/document.xml": body("") });
    const edit = (at: (v: DataView, dir: number, end: number) => void) => {
      const b = good.slice();
      const v = new DataView(b.buffer);
      at(v, v.getUint32(b.length - 6, true), b.length - 22);
      return convertOffice(b);
    };
    await expect(edit((v, d) => v.setUint32(d, 0, true))).rejects.toThrow("damaged");
    await expect(edit((v, d) => v.setUint32(d + 42, 1e9, true))).rejects.toThrow("damaged");
    await expect(edit((v, d) => v.setUint32(d + 20, 1e9, true))).rejects.toThrow("damaged");
    await expect(edit((v, d) => v.setUint16(d + 8, 1, true))).rejects.toThrow("password");
    await expect(edit((v, d) => v.setUint16(d + 10, 12, true))).rejects.toThrow("not supported");
    await expect(edit((v, _, e) => v.setUint16(e + 10, 0xffff, true))).rejects.toThrow("too large");
  });

  it("stops a zip bomb", { timeout: 60_000 }, async () => {
    // 1 MB of zeros deflated, repeated as stored blocks would be large, so make one real big stream.
    const huge = deflateRawSync(Buffer.alloc(257 * 1024 * 1024), { level: 1 });
    const e = readZip(await zip({ x: "" }))[0]!;
    await expect(unpack({ ...e, data: new Uint8Array(huge) })).rejects.toThrow("too large");
    const good = await pack("a", new TextEncoder().encode("evsjv"));
    await expect(unpack({ ...good, crc: 1 })).rejects.toThrow("damaged");
  });

  it("reads parts that are stored without compression", async () => {
    const e = readZip(await zip({ x: "" }))[0]!;
    expect(await unpack({ ...e, method: 0, data: enc.encode("hi") })).toEqual(enc.encode("hi"));
  });
});

describe("XML", () => {
  it("writes back what it read", () => {
    const s = `<?xml version="1.0"?>\n<a x="1" y:z="&#x995;&amp;">t &lt; <![CDATA[<b>]]><!-- <c> --><b/> end</a>\n`;
    expect(writeXml(parseXml(s))).toBe(s);
    expect(textOf(parseXml(s))).toBe("\nt < <b> end\n");
  });
  it("reads character references", () => {
    expect(textOf(parseXml("<a>&#2453;&#x995;&apos;&nope;&#x110000;</a>"))).toBe(
      "কক'&nope;&#x110000;",
    );
  });
});
