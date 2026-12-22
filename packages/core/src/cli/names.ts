import { readFile, writeFile } from "node:fs/promises";
import { parseCsv, writeCsv } from "../internal/csv.js";
import { explainNameMatch, findNamePairs } from "../name-pairs.js";
import type { NameMatch } from "../names.js";
import { UsageError } from "./io.js";
import type { Io } from "./io.js";

export interface NamesArgs {
  column?: string;
  with?: string;
  withColumn?: string;
  /** Columns that must hold the same value, such as a date of birth. */
  same?: readonly string[];
  out?: string;
}

interface Row {
  line: number;
  name: string;
  same: string;
}

async function load(file: string, column: string | undefined, same: readonly string[]) {
  const text = await readFile(file, "utf8").catch(() => {
    throw new UsageError(`Cannot read ${file}`);
  });
  const [head = [], ...body] = parseCsv(text);
  const find = (name: string): number => {
    const i = head.findIndex((h) => h.trim().toLowerCase() === name.trim().toLowerCase());
    if (i < 0) throw new UsageError(`${file} has no column "${name}". It has: ${head.join(", ")}`);
    return i;
  };
  const at = find(column ?? "name");
  const sameAt = same.map(find);
  return body.map((r, i): Row => ({
    line: i + 2,
    name: (r[at] ?? "").trim().slice(0, 300),
    same: sameAt.map((k) => (r[k] ?? "").trim()).join("\u0000"),
  }));
}

export async function namesCommand(
  files: readonly string[],
  args: NamesArgs,
  io: Io,
): Promise<number> {
  if (files.length !== 1) throw new UsageError("Name one CSV file");
  const same = args.same ?? [];
  const left = await load(files[0] as string, args.column, same);
  const right =
    args.with === undefined ? null : await load(args.with, args.withColumn ?? args.column, same);
  // Rows are only compared when the columns in --same are equal, so each value is its own list.
  const groups = new Map<string, { left: Row[]; right: Row[] }>();
  const group = (r: Row) => {
    const g = groups.get(r.same) ?? { left: [], right: [] };
    groups.set(r.same, g);
    return g;
  };
  for (const r of left) group(r).left.push(r);
  if (right) for (const r of right) group(r).right.push(r);

  const names = (rows: readonly Row[]) => rows.map((r) => r.name);
  const found: { a: Row; b: Row; m: NameMatch }[] = [];
  for (const g of groups.values()) {
    const others = right ? g.right : g.left;
    for (const p of findNamePairs(names(g.left), right && names(others)))
      found.push({ a: g.left[p.a] as Row, b: others[p.b] as Row, m: p.match });
  }
  found.sort((x, y) => y.m.score - x.m.score || x.a.line - y.a.line || x.b.line - y.b.line);
  const csv = writeCsv([
    ["verdict", "score", "row a", "name a", "row b", "name b", "why"],
    ...found.map((f) => [
      f.m.verdict,
      f.m.score,
      f.a.line,
      f.a.name,
      f.b.line,
      f.b.name,
      explainNameMatch(f.m),
    ]),
  ]);
  if (args.out === undefined) io.out(csv.replace(/^\uFEFF/, "").trimEnd());
  else await writeFile(args.out, csv);
  const n = found.filter((f) => f.m.verdict === "match").length;
  io.err(
    `${left.length} rows: ${n} pairs with the same name, ${found.length - n} to review.` +
      (args.out === undefined ? "" : ` Saved in ${args.out}.`),
  );
  io.err("Two people can share a name. Check another detail before you merge any record.");
  return 0;
}
