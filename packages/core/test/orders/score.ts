import { banglaSearchKey } from "../../src/index.js";
import type { OrderPart, OrderReading } from "../../src/orders.js";

/** One line of held-out.json or tuning.json. The README in this folder explains the keys. */
export interface Case {
  text: string;
  n?: string;
  p?: string;
  d?: string;
  a?: string;
  r?: string;
  g?: string;
  t?: string;
  ask?: string[];
}
export type Outcome =
  /** Right, and it said that it is sure. */
  | "right"
  /** Right, or left open, and it asks a person to look. */
  | "asked"
  /** The message says it, but the reader found nothing. The seller sees an empty box. */
  | "missed"
  /** Wrong, but it asks a person to look. */
  | "wrong-asked"
  /** Wrong, and it said that it is sure. This is the one that sends a parcel to the wrong place. */
  | "wrong"
  /** The message does not say it, and the reader found nothing. */
  | "empty";

const words = (s: string): string[] =>
  banglaSearchKey(s)
    // "1ta" and "1 ta" are the same.
    .replace(/(?<=\d)(?=[^\d\s])|(?<=[^\d\s])(?=\d)/gu, " ")
    .toLowerCase()
    .match(/[\p{L}\p{M}\d]+/gu) ?? [];
const holds = (value: string, wanted: string): boolean => {
  const all = words(value);
  return words(wanted).every((w) => all.includes(w));
};
const same = (a: string, b: string): boolean => words(a).join(" ") === words(b).join(" ");

export function judge(c: Case, r: OrderReading): Record<OrderPart, Outcome> {
  const ask = new Set(c.ask);
  const one = (
    part: OrderPart,
    wanted: string | undefined,
    right: (value: string) => boolean,
  ): Outcome => {
    const got = r[part];
    if (wanted === undefined) {
      // Nothing can be right here, or the message leaves it open.
      if (!got || got.value === null) return got || ask.has(part) ? "asked" : "empty";
      return got.sure ? "wrong" : ask.has(part) ? "asked" : "wrong-asked";
    }
    if (!got) return "missed";
    if (got.value === null) return "asked";
    if (!right(got.value)) return got.sure ? "wrong" : ask.has(part) ? "asked" : "wrong-asked";
    // Right by luck: the message leaves it open, so a person has to look.
    if (got.sure) return ask.has(part) ? "wrong" : "right";
    return "asked";
  };
  const others = [c.n, c.g].filter((x): x is string => x !== undefined);
  const address = (): Outcome => {
    // Only an area is written, so the reader must say that this is not enough for a parcel.
    if (c.r === undefined && (c.d !== undefined || r.address))
      return r.address?.sure ? "wrong" : "asked";
    return one("address", c.r, (v) => holds(v, c.r!) && !others.some((o) => holds(v, o)));
  };
  return {
    name: one("name", c.n, (v) => same(v, c.n!)),
    phone: one("phone", c.p, (v) => v === c.p),
    area: one("area", c.d, () => {
      const place = r.area!.place;
      if (r.area!.district !== c.d) return false;
      return c.a === undefined ? true : c.a.split("/").includes(place ?? "");
    }),
    address: address(),
    product: one(
      "product",
      c.g,
      (v) => holds(v, c.g!) && words(v).length <= words(c.g!).length + 4,
    ),
    amount: one("amount", c.t, (v) => v === c.t),
  };
}

export const PARTS: readonly OrderPart[] = [
  "name",
  "phone",
  "area",
  "address",
  "product",
  "amount",
];

export function tally(
  all: readonly Record<OrderPart, Outcome>[],
): Record<OrderPart, Record<Outcome, number>> {
  const zero = (): Record<Outcome, number> => ({
    right: 0,
    asked: 0,
    missed: 0,
    "wrong-asked": 0,
    wrong: 0,
    empty: 0,
  });
  const out = Object.fromEntries(PARTS.map((p) => [p, zero()])) as Record<
    OrderPart,
    Record<Outcome, number>
  >;
  for (const one of all) for (const p of PARTS) out[p][one[p]]++;
  return out;
}
