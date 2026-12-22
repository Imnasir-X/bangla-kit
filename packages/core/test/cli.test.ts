import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OFFICE_PLACES } from "../src/cli/convert.js";
import { run } from "../src/cli/run.js";
import { parseCsv, writeCsv } from "../src/internal/csv.js";
import { zipFiles } from "../src/office.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "bk-test-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function cli(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await run(argv, { out: (l) => out.push(l), err: (l) => err.push(l) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}
const docx = (text: string, font = "SutonnyMJ") =>
  zipFiles([
    {
      name: "word/document.xml",
      data: new TextEncoder().encode(
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:rFonts w:ascii="${font}"/></w:rPr><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
      ),
    },
  ]);

describe("bangla-kit convert", () => {
  it("converts a folder, keeps its shape and the originals, and writes a report", async () => {
    await mkdir(join(dir, "in/2009"), { recursive: true });
    const input = await docx("Avgvi evsjv");
    await writeFile(join(dir, "in/2009/letter.docx"), input);
    await writeFile(join(dir, "in/~$open.docx"), "x");
    await writeFile(join(dir, "in/photo.jpg"), "x");
    await writeFile(join(dir, "in/english.docx"), await docx("Hello", "Arial"));
    await writeFile(join(dir, "in/broken.docx"), "x");
    const cp1252 = Buffer.from([0x86, ...Buffer.from("mvbvi evsjv"), 0x87, ...Buffer.from("`k")]);
    await writeFile(join(dir, "in/old.txt"), cp1252);
    await writeFile(join(dir, "in/plain.txt"), "Hello there");
    const args = ["--out", join(dir, "out"), "--report", join(dir, "r.csv")];
    const r = await cli("convert", join(dir, "in"), ...args);
    expect(r.code).toBe(1); // one file is broken
    expect(r.out).toContain("2 converted, 2 without Bijoy text, 0 skipped, 1 failed");
    expect(await readdir(join(dir, "out"))).toEqual(["2009", "old-unicode.txt"]);
    expect(await readFile(join(dir, "out/old-unicode.txt"), "utf8")).toBe("\uFEFFসোনার বাংলাদেশ");
    expect(new Uint8Array(await readFile(join(dir, "in/2009/letter.docx")))).toEqual(input);
    const report = parseCsv(await readFile(join(dir, "r.csv"), "utf8"));
    expect(report).toHaveLength(6);

    const again = await cli("convert", join(dir, "in/2009"), "--out", join(dir, "out/2009"));
    expect(again.out).toContain("exists already, use --force");
    const forced = await cli(
      "convert",
      join(dir, "in/2009"),
      "--out",
      join(dir, "out/2009"),
      "--force",
    );
    expect(forced.out).toContain("1 converted");
  });

  it("saves beside the file by default and does not convert its own results", async () => {
    await writeFile(join(dir, "a.docx"), await docx("evsjv"));
    await cli("convert", dir);
    expect(await readdir(dir)).toEqual(["a-unicode.docx", "a.docx"]);
    expect((await cli("convert", dir, "--force")).out).toContain("1 converted");
    const inside = await cli("convert", dir, "--out", join(dir, "new"));
    expect(inside.out).toContain("1 converted");
    expect((await cli("convert", dir, "--out", join(dir, "new"), "--force")).out).toContain(
      "1 converted",
    );
    expect(await readdir(join(dir, "new"))).toEqual(["a-unicode.docx"]);
  });

  it("uses LibreOffice for old types, and never writes two files to one name", async () => {
    // Stands in for LibreOffice: saves the ready file that lies beside this script.
    const fake = join(dir, "soffice");
    await writeFile(join(dir, "ready"), await docx("evsjv x\u20ACx"));
    await writeFile(
      fake,
      `#!/bin/sh\nwhile [ "$1" != "--outdir" ]; do shift; done\ncp "${dir}/ready" "$2/a.docx"\n`,
    );
    await chmod(fake, 0o755);
    await mkdir(join(dir, "in"));
    await writeFile(join(dir, "in/a.doc"), "x");
    await writeFile(join(dir, "in/a.docx"), await docx("evsjv"));
    const r = await cli("convert", join(dir, "in"), "--soffice", fake);
    expect(r.out).toContain("2 converted");
    expect(r.out).toContain("1 to check");
    expect(await readdir(join(dir, "in"))).toEqual([
      "a-unicode.docx",
      "a.doc",
      "a.docx",
      "a.docx-unicode.docx",
    ]);
  });

  it("converts one file by name", async () => {
    await writeFile(join(dir, "a.docx"), await docx("evsjv"));
    expect((await cli("convert", join(dir, "a.docx"))).out).toContain("1 converted");
    expect(await readdir(dir)).toEqual(["a-unicode.docx", "a.docx"]);
  });

  it("says what to do with an old file when LibreOffice is not installed", async () => {
    await writeFile(join(dir, "a.doc"), "x");
    const places = OFFICE_PLACES.splice(0);
    try {
      expect((await cli("convert", dir)).out).toContain("Install LibreOffice");
    } finally {
      OFFICE_PLACES.push(...places);
    }
  });

  it("explains mistakes", async () => {
    expect((await cli("convert")).code).toBe(2);
    expect((await cli("convert", join(dir, "none"))).err).toContain("Cannot find");
    await writeFile(join(dir, "a.doc"), "x");
    expect((await cli("convert", dir, "--soffice", join(dir, "none"))).err).toContain("no program");
  });
});

describe("bangla-kit names", () => {
  const list =
    "id,Name,dob\n1,মোঃ রহিম উদ্দিন,1990\n2,Md. Raheem Uddin,1990\n3,Karim Khan,1980\n4,Rahim Uddin,1971\n";
  it("finds pairs inside one list", async () => {
    const f = join(dir, "a.csv");
    await writeFile(f, list);
    const r = await cli("names", f);
    expect(parseCsv(r.out)).toHaveLength(4);
    expect(r.err).toContain("3 pairs with the same name, 0 to review");
    const same = await cli("names", f, "--same", "dob", "--out", join(dir, "p.csv"));
    expect(same.err).toContain("1 pairs with the same name");
    const pairs = parseCsv(await readFile(join(dir, "p.csv"), "utf8"));
    expect(pairs[1]?.slice(0, 6)).toEqual([
      "match",
      "98",
      "2",
      "মোঃ রহিম উদ্দিন",
      "3",
      "Md. Raheem Uddin",
    ]);
  });
  it("compares two lists", async () => {
    await writeFile(join(dir, "a.csv"), list);
    await writeFile(join(dir, "b.csv"), "full name;x\nKhan, Karim;1\n");
    const r = await cli(
      "names",
      join(dir, "a.csv"),
      "--with",
      join(dir, "b.csv"),
      "--with-column",
      "Full Name",
    );
    expect(parseCsv(r.out)).toHaveLength(2);
    expect(r.out).toContain("words in another order");
  });
  it("explains mistakes", async () => {
    await writeFile(join(dir, "a.csv"), list);
    expect((await cli("names")).code).toBe(2);
    expect((await cli("names", join(dir, "none.csv"))).err).toContain("Cannot read");
    expect((await cli("names", join(dir, "a.csv"), "--column", "zz")).err).toContain(
      "It has: id, Name, dob",
    );
  });
});

describe("the other commands", () => {
  it("match", async () => {
    const r = await cli("match", "মরহুম আব্দুল করিম", "Karim, Abdul");
    expect(r.out).toContain("match, score 9");
    expect(r.out).toContain("one says the person has died");
    expect((await cli("match", "Rahim", "Rahim")).out).toBe("match, score 100");
    expect((await cli("match", "one")).code).toBe(2);
  });
  it("sms", async () => {
    const text = `Your bill is ৳500 – ${"x".repeat(60)}`;
    expect((await cli("sms", text)).out).toContain("Cheaper, 1 SMS:\nYour bill is Tk 500 -");
    expect((await cli("sms", "ক".repeat(72))).out).toContain("Cut 2 more");
    await writeFile(join(dir, "m.txt"), `🎉${"x".repeat(80)}`);
    expect((await cli("sms", "--file", join(dir, "m.txt"))).out).toContain("costs more: 🎉");
    expect((await cli("sms")).code).toBe(2);
  });
  it("help and unknown input", async () => {
    expect((await cli("--help")).code).toBe(0);
    expect((await cli()).code).toBe(2);
    expect((await cli("nope")).err).toContain("Unknown command");
    expect((await cli("match", "--nope")).code).toBe(2);
    expect((await cli("sms", "--file", join(dir, "none"))).code).toBe(1);
  });
});

describe("CSV", () => {
  it("reads quotes, line ends and separators", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\n",2\n\nlast,')).toEqual([
      ["a", "b"],
      ['x, "y"\n', "2"],
      ["last", ""],
    ]);
    expect(parseCsv("a\tb\r1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(parseCsv("")).toEqual([]);
  });
  it("writes cells that a spreadsheet will not run", () => {
    expect(writeCsv([["=1+1", -5, 'a"b']])).toBe(`\uFEFF'=1+1,-5,"a""b"\r\n`);
  });
});
