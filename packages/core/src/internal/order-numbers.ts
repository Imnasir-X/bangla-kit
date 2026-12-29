import { parseAmount } from "../amount.js";
import { isValidPhone, parsePhone } from "../phone.js";
import type { OrderField } from "../orders.js";

export interface Span {
  start: number;
  end: number;
}
export interface Found {
  field: OrderField | null;
  /** What to take out of the message, so that nothing else reads it. */
  spans: Span[];
}

const PHONE_WORD =
  "(?:customer|alt\\w*|বিকল্প|amar|আমার|my|her|his|ওর)?\\s*(?:mobile|mob|phone|phn|ph|number|num|no|nmbr|contact|cell|tel|call|hotline|whatsapp|imo|bkash|nagad|মোবাইল|মোবাঃ?|মোবা|ফোন|নাম্বার|নম্বর|নাম্বারঃ?|নং|কন্টাক্ট|বিকাশ|হোয়াটসঅ্যাপ)";
const BEFORE_PHONE = new RegExp(
  `(?<![\\p{L}\\p{M}])${PHONE_WORD}(?:\\s*(?:no|num|number|নাম্বার|নম্বর|নং))?(?:\\s*(?:ta|টা|is|হলো|ache|আছে))?[ঃ\\s:=.()\\-–]*$`,
  "u",
);
/** A second number, or one that is not for calls. */
const OTHER_PHONE = /alt|বিকল্প|2nd|second|other|whatsapp|হোয়াটস|imo|bkash|বিকাশ|nagad|hotline/;
const PHONE = /(?<![\d.])\+?[\doO](?:[\s().\-–]{0,2}[\doO]){7,15}(?![\d])/g;

/** Groups that people really write: 01712 345678, 017 1234 5678, or one digit at a time. */
const wellCut = (groups: string[]): boolean =>
  groups.every((g) => g.length >= 2) || (groups.length > 8 && groups.every((g) => g.length === 1));

export function readPhone(text: string, t: string): Found {
  const spans: Span[] = [];
  const good: { national: string; said: string; other: boolean }[] = [];
  const bad: { said: string; digits: string }[] = [];
  for (const line of t.matchAll(PHONE)) {
    // Cut at the end of 11 digits, so that "01712345678 2 ta" does not take the 2.
    let raw = line[0].replace(/[o]/g, "0");
    const letters = raw !== line[0];
    const prefix = /^\+?(?:00)?88[\s-]{0,2}(?=0?[\s-]{0,2}1)/.exec(raw)?.[0] ?? "";
    const own = raw.slice(prefix.length);
    // "size 28. 01712345678" is one run of digits, and the phone starts at 01.
    const from = Math.max(
      own.search(/0[\s().\-–]{0,2}1[\s().\-–]{0,2}[3-9]/),
      own.search(/^1[3-9]/),
    );
    if (from < 0) continue;
    const want = raw.slice(prefix.length + from).startsWith("0") ? 11 : 10;
    let at = prefix.length + from;
    let digits = 0;
    while (at < raw.length && digits < want) if (/\d/.test(raw[at++]!)) digits++;
    const rest = raw.slice(at);
    if (/^\d/.test(rest)) at = raw.length;
    raw = raw.slice(0, at);
    const lead = prefix ? 0 : from;
    const body = raw.slice(prefix.length + from).trim();
    const clean = body.replace(/\D/g, "");
    if (!/^0?1/.test(clean) || (want === 10 && !prefix && clean.length < 10)) continue;
    let start = line.index + lead;
    let end = line.index + raw.length;
    const label = BEFORE_PHONE.exec(t.slice(Math.max(0, start - 60), start).replace(/^.*\n/s, ""));
    const tail = /^\s*\(([^)\n]{2,14})\)/.exec(t.slice(end, end + 20));
    if (label) start -= label[0].length;
    if (tail) end += tail[0].length;
    const said = text.slice(line.index + lead, line.index + raw.length).trim();
    const groups = body.split(/\D+/).filter(Boolean);
    const known = `${label?.[0] ?? ""} ${tail?.[1] ?? ""}`;
    if (isValidPhone(clean) && wellCut(groups) && !letters && (want === 11 || prefix)) {
      const { national } = parsePhone(clean);
      const old = good.find((g) => g.national === national);
      if (!old) good.push({ national, said, other: OTHER_PHONE.test(known) });
      spans.push({ start, end });
    } else if (/^(?:01[3-9]\d{5,10}|1[3-9]\d{8})$/.test(clean)) {
      bad.push({ said, digits: clean });
      spans.push({ start, end });
    }
  }
  good.sort((a, b) => Number(a.other) - Number(b.other));
  const [first, ...rest] = good;
  if (first) {
    const unclear = rest.some((r) => !r.other) || first.other;
    const why = first.other
      ? "It is not said that this is the number to call"
      : "Two numbers are given";
    return {
      field: {
        value: first.national,
        said: first.said,
        sure: !unclear && bad.length === 0,
        others: rest.map((r) => r.national),
        ...(unclear ? { why } : bad.length ? { why: "Another number is written wrong" } : {}),
      },
      spans,
    };
  }
  const wrong = bad[0];
  if (!wrong) return { field: null, spans };
  const n = wrong.digits.replace(/^1/, "01").length;
  const why = n === 11 ? "This number is written in a strange way" : `It has ${n} digits, not 11`;
  return { field: { value: null, said: wrong.said, sure: false, others: [], why }, spans };
}

const N = "\\d{1,3}(?:,\\d{2,3})+|\\d{1,7}(?:\\.\\d{1,2})?";
const CUR = "৳|tk\\.?|takar|taka|টাকার|টাকায়|টাকা|bdt|/-|/=|=/";
const AMOUNT = new RegExp(
  `(?<![\\d.,/])(?:(৳|tk\\.?|taka|bdt)\\s*[:=]?\\s*)?(?<![\\d.,/-])(${N})(?:\\s*(k|hajar|hazar|হাজার|sho|shoto|শত|শো|শ)(?![\\p{L}\\p{M}])(?:\\s*(\\d{1,3})(?:\\s*(?:sho|shoto|শত|শো|শ))?(?![\\d\\p{L}]))?)?(?:\\s*(${CUR}))?(?![\\d\\p{L}\\p{M}])`,
  "gu",
);
const TOTAL =
  "total|with delivery|including delivery|সর্বমোট|মোট|সব (?:মিলিয়ে|মিলে|সহ)|(?:shob|sob) (?:miliye|mile|soho|shoho)|mot|cod|cash on delivery|ক্যাশ অন(?: ডেলিভারি)?|bill|বিল|(?:সহ|soho)";
const DUE = "baki|বাকি|due|বকেয়া";
const PAID =
  "(?:advance|অ্যাডভান্স|এডভান্স|অগ্রিম|ogrim)(?:\\s+paid)?|paid|(?:via\\s+)?(?:bkash|nagad|বিকাশে|বিকাশ|নগদে|নগদ)(?:\\s+(?:korsi|korechi|korlam|disi|করছি|করেছি|দিছি))?";
const DELIVERY =
  "(?:delivery|ডেলিভারি|shipping|courier)(?:\\s*(?:charge|চার্জ|cost|fee))?|charge|চার্জ";
const PRICE = "price|dam|দাম|মূল্য|amount|rate|taka|টাকা|tk";
const LABEL = new RegExp(
  `(?<![\\p{L}\\p{M}])(?:(${TOTAL})|(${DUE})|(${PAID})|(${DELIVERY})|(${PRICE}))(?![\\p{L}\\p{M}])`,
  "gu",
);
type Role = "total" | "due" | "paid" | "delivery" | "price";
const ROLES: readonly Role[] = ["total", "due", "paid", "delivery", "price"];
const SUM = new RegExp(
  `(?<![\\d.,/])(${N})\\s*(?:${CUR})?\\s*\\+\\s*(?:[\\p{L}\\p{M}]+\\s+){0,2}(${N})\\s*(?:${CUR})?(?:\\s*(?:delivery|ডেলিভারি)(?:\\s*(?:charge|চার্জ))?)?(?:\\s*=\\s*(${N})\\s*(?:${CUR})?)?(?![\\d\\p{L}])`,
  "gu",
);
const COUNT =
  /(?<![\d.])(\d{1,3})\s*(?:ta|ti|pcs?|pis|pieces|টা|টি|পিস|joda|jora|জোড়া|sets?|সেট|packs?|packet|box|bottle|প্যাক|প্যাকেট|বক্স|বোতল|x)(?![\p{L}\p{M}\d])|(?<![\p{L}\d])[x×]\s*(\d{1,2})(?!\d)/gu;
const COUNT_WORDS: readonly (readonly [RegExp, number])[] = [
  [/(?<![\p{L}\p{M}])(?:duita|duiti|duta|দুইটা|দুইটি|দুটা|দুটি|দুটো)(?![\p{L}\p{M}])/u, 2],
  [/(?<![\p{L}\p{M}])(?:tinta|তিনটা|তিনটি|তিনটে)(?![\p{L}\p{M}])/u, 3],
  [/(?<![\p{L}\p{M}])(?:charta|চারটা|চারটি)(?![\p{L}\p{M}])/u, 4],
];

/** "1200 takar juta" */
const PRICE_TAG = "It is the price of the thing, not said as the bill";
const plain = (s: string): number => Number(s.replace(/,/g, ""));

/** How many things are ordered, when it is written once. */
function count(t: string): number {
  const all = [...t.matchAll(COUNT)].map((m) => Number(m[1] ?? m[2]));
  for (const [word, n] of COUNT_WORDS) if (word.test(t)) all.push(n);
  return all.length === 1 ? all[0]! : all.length;
}

/** The amount to collect. `t` must no longer hold the phone numbers. */
export function readAmount(text: string, t: string): Found {
  const spans: Span[] = [];
  const found: {
    value: number;
    role: Role | null;
    said: string;
    flag?: string;
    more?: number[];
  }[] = [];
  let rest = t;
  for (const m of t.matchAll(SUM)) {
    const [a, b] = [plain(m[1]!), plain(m[2]!)];
    if (a < 50) continue;
    const span = widen(t, m.index, m.index + m[0].length);
    spans.push(span);
    rest = blank(rest, span);
    const said = text.slice(m.index, m.index + m[0].length).trim();
    if (m[3]) found.push({ value: plain(m[3]), role: "total", said });
    else
      found.push({
        value: a + b,
        role: "price",
        said,
        more: [a],
        flag: "Delivery may be separate",
      });
  }
  for (const m of rest.matchAll(AMOUNT)) {
    const [whole, mark, number, unit, more, after] = m;
    const start = m.index;
    const end = start + whole.trimEnd().length;
    const line = rest.slice(rest.lastIndexOf("\n", start - 1) + 1, start).slice(-40);
    const labels = [...line.matchAll(LABEL)];
    const label = labels[labels.length - 1];
    const gap = label ? line.slice(label.index + label[0].length) : "x";
    const next =
      !!label && /^[ঃ\s:=.\-–]*(?:(?:hobe|is|ta|টা|with delivery|ডেলিভারি সহ)\s+)?$/.test(gap);
    const money = Boolean(mark || (after && after !== "/"));
    let value = plain(number!);
    if (unit) {
      value *= /^(?:k|h|হ)/.test(unit) ? 1000 : 100;
      if (more) value += plain(more) * (plain(more) < 10 && value >= 1000 ? 100 : 1);
    }
    if (value < 5) continue;
    const role = (l: RegExpMatchArray): Role => ROLES[l.slice(1).findIndex(Boolean)] as Role;
    let kind: Role | null = label && !/\d/.test(gap) ? role(label) : null;
    const tail = rest.slice(end, end + 30).split("\n")[0]!;
    const behind = new RegExp(
      `^\\s*(?:(${TOTAL})|(${DUE})|(${PAID})|(${DELIVERY}))(?![\\p{L}\\p{M}])`,
      "u",
    ).exec(tail);
    const said = next || (behind && !behind[4]);
    if (!money && !(said && value >= (next ? 20 : 50) && !/^0/.test(number!))) continue;
    if ((kind === null || kind === "price") && behind) kind = role(behind);
    const flag = /^\s*(?:kore|করে|each|per|প্রতি)(?![\p{L}\p{M}])/u.test(tail)
      ? "each"
      : /^\s*\+\s*(?:delivery|ডেলিভারি|charge|চার্জ)/.test(tail)
        ? "Delivery may be separate"
        : /^(?:takar|টাকার)$/.test(after ?? "") || /^\s*(?:er|এর)(?![\p{L}\p{M}])/u.test(tail)
          ? PRICE_TAG
          : /^\s*(?:na|to|তো|না|total|mot|মোট)?\s*\?/.test(tail)
            ? "It is a question"
            : undefined;
    const span = widen(rest, start, end);
    spans.push(span);
    found.push({ value, role: kind, said: text.slice(start, end).trim(), flag });
  }
  if (found.length === 0) {
    const words = inWords(text, t);
    if (words) return words;
    // A number alone on its line is most likely the price.
    const alone =
      /(?:^|\n|\/ |(?<=\d ?)(?:ta|pcs?|pis|টা|টি|পিস)[ \t])[ \t]*(\d{1,2},\d{3}|\d{3,5})[ \t]*(?=\n|$)/.exec(
        t,
      );
    if (!alone) return { field: null, spans };
    const start = alone.index + alone[0].indexOf(alone[1]!);
    const end = start + alone[1]!.length;
    const why = "A number with no word such as taka";
    const said = text.slice(start, end);
    return {
      field: { value: String(plain(alone[1]!)), said, sure: false, others: [], why },
      spans: [{ start, end }],
    };
  }
  return { field: decide(found, count(rest), t), spans };
}

function decide(
  found: { value: number; role: Role | null; said: string; flag?: string; more?: number[] }[],
  pieces: number,
  t: string,
): OrderField | null {
  const of = (r: Role): typeof found => found.filter((f) => f.role === r);
  const goods = found.filter((f) => f.role === null || f.role === "price");
  const paid = of("paid");
  const make = (f: (typeof found)[number], why?: string, others: number[] = []): OrderField => ({
    value: String(f.value),
    said: f.said,
    sure: !why,
    others: [...new Set(others)].filter((o) => o !== f.value).map(String),
    ...(why ? { why } : {}),
  });
  const values = (list: typeof found): number[] => list.map((f) => f.value);
  if (paid.length || of("due").length) {
    const main = of("due")[0] ?? of("total")[0] ?? goods[0];
    if (!main) return null;
    const less = main.role === "due" ? [] : [main.value - (paid[0]?.value ?? 0)];
    return make(main, "Part of it is already paid", [...less, ...values(of("total"))]);
  }
  const totals = of("total");
  if (totals.length) {
    const last = totals[totals.length - 1]!;
    const two = new Set(values(totals)).size > 1;
    // "Total 1400, delivery 120 extra"
    const extra = /(?<![\p{L}\p{M}])(?:alada|extra|আলাদা|বাদে)(?![\p{L}\p{M}])/u.test(t)
      ? of("delivery")[0]
      : undefined;
    if (extra && !two) return make(last, "Delivery may be separate", [last.value + extra.value]);
    return make(last, two ? "Two totals are given" : last.flag, values(totals));
  }
  const first = goods[0];
  if (!first) return null;
  const extra = of("delivery")[0];
  if (extra) return make(first, "Delivery may be separate", [first.value + extra.value]);
  if (first.flag === "each")
    return make(first, "It is the price of one", pieces > 1 ? [first.value * pieces] : []);
  if (new Set(values(goods)).size > 1)
    return make(first, "More than one price is given", values(goods));
  if (first.flag) return make(first, first.flag, first.more);
  if (pieces > 1) return make(first, "It may be for one or for all", [first.value * pieces]);
  return make(first);
}

/** The Banglish number words, for "dui hajar taka". */
const BANGLISH: Readonly<Record<string, string>> = {
  ...{ ek: "এক", dui: "দুই", tin: "তিন", char: "চার", pach: "পাঁচ", panch: "পাঁচ", choy: "ছয়" },
  ...{ sat: "সাত", shat: "সাত", at: "আট", aat: "আট", noy: "নয়", dosh: "দশ", egaro: "এগারো" },
  ...{ baro: "বারো", tero: "তেরো", choddo: "চৌদ্দ", ponero: "পনেরো", sholo: "ষোলো" },
  ...{ der: "দেড়", arai: "আড়াই", share: "সাড়ে", sare: "সাড়ে", hajar: "হাজার", hazar: "হাজার" },
  ...{ sho: "শো", so: "শো", shoto: "শত", ponchash: "পঞ্চাশ" },
};

/** বারোশো টাকা, দেড় হাজার টাকা, dui hajar taka */
function inWords(text: string, t: string): Found | null {
  const m = /((?:[\u0980-\u09FF]+[ \t]+|[a-z]+[ \t]+){1,6})(টাকার?|takar?)(?![\p{L}\p{M}])/u.exec(
    t,
  );
  if (!m) return null;
  const words = m[1]!.trim().split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const part = words.slice(i).join(" ");
    try {
      const bangla = words.slice(i).map((w) => BANGLISH[w] ?? w);
      if (bangla.some((w) => /[a-z]/.test(w))) continue;
      const { value } = parseAmount(bangla.join(" "));
      if (Number(value) < 20) continue;
      const start = m.index + m[1]!.lastIndexOf(part);
      const end = m.index + m[0].length;
      const said = text.slice(start, end);
      const tag = /র$|r$/.test(m[2]!) ? { why: PRICE_TAG } : {};
      return {
        field: { value, said, sure: !tag.why, others: [], ...tag },
        spans: [{ start, end }],
      };
    } catch {
      // Not a number from here on: try with one word less.
    }
  }
  return null;
}

/** Takes the words that belong to an amount with it: "Total: ", "delivery charge soho", "cash on delivery". */
function widen(t: string, start: number, end: number): Span {
  const any = `(?:${TOTAL}|${DUE}|${PAID}|${DELIVERY}|${PRICE})`;
  const before = new RegExp(
    `(?<![\\p{L}\\p{M}])(?:${any}[ঃ\\s:=.\\-–(]*(?:hobe\\s+|is\\s+)?)+$`,
    "u",
  ).exec(t.slice(Math.max(0, start - 60), start).replace(/^.*\n/s, ""));
  const after = new RegExp(
    `^(?:[\\s(]*(?:with|including|only|মাত্র|kore|করে|each|${any})(?![\\p{L}\\p{M}])\\)?)+`,
    "u",
  ).exec(t.slice(end, end + 50).split("\n")[0]!);
  return { start: start - (before?.[0].length ?? 0), end: end + (after?.[0].length ?? 0) };
}

/** Puts a break where the span was. Everything else keeps its place. */
export const blank = (s: string, { start, end }: Span): string =>
  s.slice(0, start) + "\n".repeat(end - start) + s.slice(end);
