import { readFile, writeFile } from "node:fs/promises";
import { parseCsv, writeCsv } from "../internal/csv.js";
import { matchNames, nameKeys } from "../names.js";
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

export const describe = (m: NameMatch): string =>
  m.reasons
    .map((r) => {
      if (r.code === "missing") return `only on one side: ${r.a || r.b}`;
      if (r.code === "order") return "words in another order";
      if (r.code === "late") return "one says the person has died";
      return `${r.code}: ${r.a} / ${r.b}`;
    })
    .join("; ");

export async function namesCommand(
  files: readonly string[],
  args: NamesArgs,
  io: Io,
): Promise<number> {
  if (files.length !== 1) throw new UsageError("Name one CSV file");
  const same = args.same ?? [];
  const left = await load(files[0] as string, args.column, same);
  const right =
    args.with === undefined ? left : await load(args.with, args.withColumn ?? args.column, same);
  const index = new Map<string, number[]>();
  const keysOf = (r: Row): string[] => nameKeys(r.name).map((k) => `${r.same}\u0001${k}`);
  right.forEach((r, j) => {
    for (const k of keysOf(r)) {
      const list = index.get(k);
      if (list) list.push(j);
      else index.set(k, [j]);
    }
  });

  const found: { a: Row; b: Row; m: NameMatch }[] = [];
  let compared = 0;
  left.forEach((a, i) => {
    const near = new Set(keysOf(a).flatMap((k) => index.get(k) ?? []));
    for (const j of near) {
      if (right === left && j <= i) continue;
      const b = right[j] as Row;
      compared++;
      const m = matchNames(a.name, b.name);
      if (m.verdict !== "different") found.push({ a, b, m });
    }
  });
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
      describe(f.m),
    ]),
  ]);
  if (args.out === undefined) io.out(csv.replace(/^\uFEFF/, "").trimEnd());
  else await writeFile(args.out, csv);
  const n = found.filter((f) => f.m.verdict === "match").length;
  io.err(
    `${compared} pairs compared: ${n} with the same name, ${found.length - n} to review.` +
      (args.out === undefined ? "" : ` Saved in ${args.out}.`),
  );
  io.err("Two people can share a name. Check another detail before you merge any record.");
  return 0;
}
