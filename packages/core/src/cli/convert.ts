import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { bijoyToUnicode, detectBanglaEncoding } from "../bijoy.js";
import { writeCsv } from "../internal/csv.js";
import { convertOffice } from "../office.js";
import type { ConvertOfficeOptions, OfficeNoteCode } from "../office.js";
import { UsageError } from "./io.js";
import type { Io } from "./io.js";

const NEW = new Set([".docx", ".xlsx", ".pptx"]);
/** Old types that LibreOffice can turn into new ones. */
const OLD: Readonly<Record<string, string>> = {
  ".doc": ".docx",
  ".rtf": ".docx",
  ".xls": ".xlsx",
  ".ppt": ".pptx",
};
const NOTES: Record<OfficeNoteCode, string> = {
  numbers: "number cells now show 123, not ১২৩",
  "list-numbers": "automatic list numbers now show 1, not ১",
  "formula-text": "formulas contain text in quotes, check them",
  symbols: "inserted symbols were left as they are",
};

export interface ConvertArgs extends ConvertOfficeOptions {
  out?: string;
  report?: string;
  force?: boolean;
  /** The LibreOffice program. Found by itself when it is installed in the usual place. */
  soffice?: string;
}

type Status = "converted" | "no Bijoy text" | "skipped" | "failed";
interface Result {
  file: string;
  output: string;
  status: Status;
  words: number;
  check: string[];
  notes: string;
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

async function findOffice(given: string | undefined): Promise<string | undefined> {
  const places = given
    ? [given]
    : [
        "/usr/bin/soffice",
        "/usr/local/bin/soffice",
        "/opt/libreoffice/program/soffice",
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
        "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
      ];
  for (const p of places) if (await exists(p)) return p;
  if (given) throw new UsageError(`There is no program at ${given}`);
  return undefined;
}

/** Every file to look at, with the folder its place in the output is measured from. */
async function collect(paths: readonly string[]): Promise<{ file: string; root: string }[]> {
  const out: { file: string; root: string }[] = [];
  const walk = async (dir: string, root: string): Promise<void> => {
    const items = await readdir(dir, { withFileTypes: true });
    for (const it of items.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(dir, it.name);
      if (it.isDirectory()) await walk(full, root);
      // Word keeps a hidden "~$name.docx" beside every open file.
      else if (it.isFile() && !it.name.startsWith("~$") && !it.name.startsWith("."))
        out.push({ file: full, root });
    }
  };
  for (const p of paths) {
    const full = resolve(p);
    const info = await stat(full).catch(() => {
      throw new UsageError(`Cannot find ${p}`);
    });
    if (info.isDirectory()) await walk(full, full);
    else out.push({ file: full, root: dirname(full) });
  }
  return out;
}

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // how Notepad saved Bijoy text
  }
}

export async function convertCommand(
  paths: readonly string[],
  args: ConvertArgs,
  io: Io,
): Promise<number> {
  if (paths.length === 0) throw new UsageError("Name at least one file or folder to convert");
  const files = await collect(paths);
  const office = await findOffice(args.soffice);
  const outDir = args.out === undefined ? undefined : resolve(args.out);
  const results: Result[] = [];
  const taken = new Set<string>();
  let work: string | undefined;

  const convertOne = async (file: string, root: string): Promise<Result | undefined> => {
    const ext = extname(file).toLowerCase();
    const newExt = OLD[ext];
    if (!NEW.has(ext) && newExt === undefined && ext !== ".txt") return undefined;
    // Do not convert our own results again when the output is inside the input folder.
    if (outDir !== undefined && !relative(outDir, file).startsWith("..") && outDir !== root)
      return undefined;
    if (basename(file, extname(file)).endsWith("-unicode")) return undefined;
    const base: Result = {
      file: relative(process.cwd(), file),
      output: "",
      status: "skipped",
      words: 0,
      check: [],
      notes: "",
    };
    const folder = outDir ? join(outDir, relative(root, dirname(file))) : dirname(file);
    let target = join(folder, `${basename(file, extname(file))}-unicode${newExt ?? ext}`);
    // letter.doc and letter.docx in one folder must not write over each other.
    if (taken.has(target)) target = join(folder, `${basename(file)}-unicode${newExt ?? ext}`);
    taken.add(target);
    if (!args.force && (await exists(target)))
      return { ...base, notes: `${relative(process.cwd(), target)} exists already, use --force` };

    let bytes: Uint8Array = await readFile(file);
    if (newExt !== undefined) {
      if (!office)
        return {
          ...base,
          notes: `${ext} is an old type. Install LibreOffice, or save it as ${newExt} first`,
        };
      work ??= await mkdtemp(join(tmpdir(), "bangla-kit-"));
      const dir = await mkdtemp(join(work, "f-"));
      await promisify(execFile)(
        office,
        [
          // Its own profile, so that it works while LibreOffice is open.
          `-env:UserInstallation=${pathToFileURL(join(work, "profile")).href}`,
          "--headless",
          "--convert-to",
          newExt.slice(1),
          "--outdir",
          dir,
          file,
        ],
        { timeout: 180_000 },
      );
      bytes = await readFile(join(dir, basename(file, extname(file)) + newExt));
    }

    let data: Uint8Array;
    if (ext === ".txt") {
      const text = decodeText(bytes);
      if (detectBanglaEncoding(text).encoding !== "bijoy")
        return { ...base, status: "no Bijoy text" };
      const out = bijoyToUnicode(text);
      base.words = (text.match(/\S+/g) ?? []).length;
      data = new TextEncoder().encode("\uFEFF" + out);
    } else {
      const r = await convertOffice(bytes, args);
      if (r.words === 0) return { ...base, status: "no Bijoy text" };
      base.words = r.words;
      base.check = r.check;
      base.notes = r.notes.map((n) => `${n.count} ${NOTES[n.code]}`).join("; ");
      data = r.file;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
    return { ...base, status: "converted", output: relative(process.cwd(), target) };
  };

  try {
    for (const { file, root } of files) {
      let r: Result | undefined;
      try {
        r = await convertOne(file, root);
      } catch (e) {
        r = {
          file: relative(process.cwd(), file),
          output: "",
          status: "failed",
          words: 0,
          check: [],
          notes: (e as Error).message,
        };
      }
      if (!r) continue;
      results.push(r);
      const detail =
        r.status === "converted"
          ? `${r.words} words${r.check.length > 0 ? `, ${r.check.length} to check` : ""} -> ${r.output}`
          : r.status;
      io.out(`${r.file}: ${detail}${r.notes === "" ? "" : ` (${r.notes})`}`);
    }
  } finally {
    if (work !== undefined) await rm(work, { recursive: true, force: true });
  }

  const n = (s: Status): number => results.filter((r) => r.status === s).length;
  io.out(
    `\n${n("converted")} converted, ${n("no Bijoy text")} without Bijoy text, ${n("skipped")} skipped, ${n("failed")} failed.`,
  );
  if (n("converted") > 0)
    io.out("Your originals were not changed. Compare a few files before you use the new ones.");
  if (args.report !== undefined) {
    await writeFile(
      args.report,
      writeCsv([
        ["file", "status", "words", "output", "words to check", "notes"],
        ...results.map((r) => [r.file, r.status, r.words, r.output, r.check.join(" "), r.notes]),
      ]),
    );
    io.out(`Report: ${args.report}`);
  }
  return n("failed") > 0 ? 1 : 0;
}
