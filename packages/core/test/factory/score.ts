import type { FactoryEntry, FactoryKind, FactoryReading } from "../../src/factory.js";

/** One line of a .jsonl file in this folder. The README explains the keys. */
export interface Case {
  id: string;
  workers: "A" | "B" | "C";
  dialect: string;
  say: string;
  heard: string;
  entries: {
    kind: FactoryKind;
    worker?: string;
    amount?: number;
    pieces?: number;
    hours?: number;
    rate?: number;
    item?: string;
  }[];
  ask?: string;
}
export type Outcome =
  /** Every fact is right, and nothing was asked. */
  | "right"
  /** Something was asked, and nothing is wrong without a question. */
  | "asked"
  /** A fact is wrong, and the question that was asked is about something else. */
  | "wrong-asked"
  /** A fact is wrong and nothing was asked. This is the one that costs money. */
  | "wrong";
export interface Judged {
  line: Outcome;
  /** Each amount, count or number of hours that was said. */
  numbers: { right: number; asked: number; wrong: number };
  why: string[];
}

/** An advance and a wage are both money paid. Which of the two it was is not judged here. */
const group = (k: FactoryKind): string => (k === "advance" || k === "wage" ? "paid" : k);
const numberOf = (e: FactoryEntry) => e.amount ?? e.pieces ?? e.hours;

export function judge(c: Case, r: FactoryReading): Judged {
  const asked = !r.sure;
  const left = [...r.entries];
  const why: string[] = [];
  const numbers = { right: 0, asked: 0, wrong: 0 };
  const take = (ok: (e: FactoryEntry) => boolean): FactoryEntry | undefined => {
    const i = left.findIndex(ok);
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  for (const e of c.entries) {
    const worker = e.worker ?? null;
    const value = e.amount ?? e.pieces ?? e.hours;
    const same = (x: FactoryEntry): boolean => group(x.kind) === group(e.kind);
    const got =
      take((x) => same(x) && (x.worker?.id ?? null) === worker && numberOf(x)?.value === value) ??
      take((x) => same(x) && worker !== null && x.worker?.id === worker) ??
      take((x) => value !== undefined && numberOf(x)?.value === value) ??
      take(same);
    if (e.kind !== "absent" && e.kind !== "present") {
      const n = got && numberOf(got);
      if (n?.sure && n.value === value && n.to === undefined) numbers.right++;
      else if (n ? !n.sure : asked) numbers.asked++;
      else {
        numbers.wrong++;
        why.push(`${n ? n.value : "no number"} for ${value ?? "an unclear one"}`);
      }
    }
    if (e.kind !== "expense" && e.kind !== "received") {
      const who = got?.worker ?? null;
      const open = who
        ? !who.sure
        : r.questions.some((q) => q.about === "worker" || q.about === "line");
      const fits = who ? who.id === worker : worker === null && (!c.ask || e.kind === "pieces");
      if (!fits && !open) why.push(`worker ${who?.id ?? "nobody"} for ${worker ?? "nobody"}`);
    }
    if (got && !same(got) && !asked) why.push(`${got.kind} for ${e.kind}`);
  }
  if (!asked && left.some((e) => e.sure)) why.push("an entry that nobody said");
  const line = why.length ? (asked ? "wrong-asked" : "wrong") : asked ? "asked" : "right";
  return { line, numbers, why };
}

export interface Total {
  lines: number;
  right: number;
  asked: number;
  "wrong-asked": number;
  wrong: number;
  numbers: { right: number; asked: number; wrong: number };
}
export function tally(all: readonly Judged[]): Total {
  const t: Total = {
    lines: all.length,
    right: 0,
    asked: 0,
    "wrong-asked": 0,
    wrong: 0,
    numbers: { right: 0, asked: 0, wrong: 0 },
  };
  for (const one of all) {
    t[one.line]++;
    for (const k of ["right", "asked", "wrong"] as const) t.numbers[k] += one.numbers[k];
  }
  return t;
}
