import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { explainNameMatch } from "../name-pairs.js";
import { matchNames } from "../names.js";
import { optimizeSms } from "../sms-optimize.js";
import { convertCommand } from "./convert.js";
import { UsageError } from "./io.js";
import type { Io } from "./io.js";
import { namesCommand } from "./names.js";

export const HELP = `bangla-kit: Bangla tools that run on your own computer. Nothing is uploaded.

  bangla-kit convert <files or folders>   Bijoy to Unicode: Word, Excel, PowerPoint, .txt
      --out <folder>          where to save (default: beside each file, as name-unicode)
      --font <name>           font for the new text (default: Nirmala UI)
      --bijoy-font <name>     also treat this font as Bijoy (can repeat)
      --report <file.csv>     a list of every file, with the words to check
      --force                 replace results of an earlier run
      --soffice <path>        LibreOffice, used for old .doc, .xls, .ppt and .rtf files

  bangla-kit names <file.csv>             find records with the same name, in Bangla or English
      --column <name>         the column with the names (default: name)
      --with <other.csv>      compare with a second list instead of inside one list
      --with-column <name>    the column in the second list
      --same <column>         only compare rows where this column is equal (can repeat)
      --out <file.csv>        where to save the pairs

  bangla-kit match <name> <name>          compare two names
  bangla-kit sms <text>                   count the SMS, and suggest a cheaper text
      --file <file.txt>       read the text from a file
`;

export async function run(argv: readonly string[], io: Io): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        out: { type: "string" },
        font: { type: "string" },
        "bijoy-font": { type: "string", multiple: true },
        report: { type: "string" },
        force: { type: "boolean" },
        soffice: { type: "string" },
        column: { type: "string" },
        with: { type: "string" },
        "with-column": { type: "string" },
        same: { type: "string", multiple: true },
        file: { type: "string" },
      },
    });
    const [command, ...rest] = positionals;
    if (values.help || command === undefined) {
      io.out(HELP);
      return values.help ? 0 : 2;
    }
    if (command === "convert") {
      return await convertCommand(rest, { ...values, bijoyFonts: values["bijoy-font"] }, io);
    }
    if (command === "names")
      return await namesCommand(rest, { ...values, withColumn: values["with-column"] }, io);
    if (command === "match") {
      if (rest.length !== 2) throw new UsageError("Give two names, each in quotes");
      const m = matchNames(rest[0] as string, rest[1] as string);
      io.out(`${m.verdict}, score ${m.score}`);
      if (m.reasons.length > 0) io.out(explainNameMatch(m));
      return 0;
    }
    if (command === "sms") {
      const text = values.file === undefined ? rest.join(" ") : await readFile(values.file, "utf8");
      if (text === "") throw new UsageError("Give the text in quotes, or --file");
      const r = optimizeSms(text);
      io.out(`${r.before.segments} SMS (${r.before.encoding}, ${r.before.units} units)`);
      if (r.savedSegments > 0) io.out(`Cheaper, ${r.after.segments} SMS:\n${r.text}`);
      else if (r.unitsToNextSaving > 0) io.out(`Cut ${r.unitsToNextSaving} more to save one SMS`);
      if (r.blockers.length > 0 && r.after.segments > 1)
        io.out(`These characters make it Unicode, which costs more: ${r.blockers.join(" ")}`);
      return 0;
    }
    throw new UsageError(`Unknown command "${command}"`);
  } catch (e) {
    const usage =
      e instanceof UsageError ||
      String((e as { code?: unknown }).code).startsWith("ERR_PARSE_ARGS");
    io.err(usage ? `${(e as Error).message}\nRun bangla-kit --help for the options.` : String(e));
    return usage ? 2 : 1;
  }
}
