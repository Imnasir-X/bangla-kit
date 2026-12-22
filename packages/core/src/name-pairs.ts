import { keysOf, matchParsed, parseName } from "./names.js";
import type { MatchNamesOptions, NameMatch, ParsedName } from "./names.js";

export interface NamePair {
  /** Index in the first list. */
  a: number;
  /** Index in the second list, or in the first one when there is no second. */
  b: number;
  match: NameMatch;
}

/**
 * Find records that may have the same name, inside one list or between two. Best pairs first.
 * It only compares names that share a key, so a list of thousands takes seconds.
 *
 * Every pair is for a person to check: two people can share a name.
 */
export function findNamePairs(
  names: readonly string[],
  other?: readonly string[] | null,
  options: MatchNamesOptions = {},
): NamePair[] {
  const left = names.map(parseName);
  const right = other ? other.map(parseName) : left;
  const index = new Map<string, number[]>();
  right.forEach((name, j) => {
    for (const k of keysOf(name)) {
      const list = index.get(k);
      if (list) list.push(j);
      else index.set(k, [j]);
    }
  });
  const out: NamePair[] = [];
  left.forEach((name, a) => {
    const near = new Set(keysOf(name).flatMap((k) => index.get(k) ?? []));
    for (const b of near) {
      if (!other && b <= a) continue;
      const match = matchParsed(name, right[b] as ParsedName, options);
      if (match.verdict !== "different") out.push({ a, b, match });
    }
  });
  return out.sort((x, y) => y.match.score - x.match.score || x.a - y.a || x.b - y.b);
}

/** The reasons of a match as one line of plain English. */
export function explainNameMatch(match: NameMatch): string {
  return match.reasons
    .map((r) => {
      if (r.code === "missing") return `only on one side: ${r.a || r.b}`;
      if (r.code === "order") return "words in another order";
      if (r.code === "late") return "one says the person has died";
      if (r.code === "prefix-conflict") return `man or woman: ${r.a} / ${r.b}`;
      return `${r.code}: ${r.a} / ${r.b}`;
    })
    .join("; ");
}
