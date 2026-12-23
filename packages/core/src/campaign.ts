import { toEnglishDigits } from "./digits.js";
import { add, make, mul, q, sub, toDecimal } from "./internal/rational.js";
import type { Q } from "./internal/rational.js";
import type { NumericInput } from "./parse.js";
import { parsePhone } from "./phone.js";
import type { Operator } from "./phone.js";
import { optimizeSms } from "./sms-optimize.js";
import type { SmsChange, SmsPlan } from "./sms-optimize.js";
import type { SmsEncoding, SmsLimits } from "./sms.js";

export { readTable, writeWorkbook } from "./internal/sheet.js";
export type { SheetData } from "./internal/sheet.js";

export type WrongNumberCode =
  | "empty"
  /** Excel shortened it to something like 8.80171E+12, so the real digits are gone. */
  | "cut-by-excel"
  | "letters"
  | "foreign"
  | "too-short"
  | "too-long"
  /** The right length, but no Bangladeshi mobile number starts like this. */
  | "prefix";

/** Plain English for each reason. */
export const WRONG_NUMBER_REASONS: Readonly<Record<WrongNumberCode, string>> = {
  empty: "No number",
  "cut-by-excel": "Excel cut the digits off",
  letters: "Not a number",
  foreign: "Not a Bangladeshi number",
  "too-short": "Too short",
  "too-long": "Too long",
  prefix: "Does not start like a mobile number",
};

export interface CampaignMessage {
  number: string;
  message: string;
  /** When it was sent, for a log. The same message on another day is not a repeat. */
  date?: string;
}

export interface CampaignOptions {
  /** What your provider charges for one SMS in taka: one price, or one for each encoding. */
  costPerSegment: NumericInput | Record<SmsEncoding, NumericInput>;
  /** True if your provider also charges for wrong numbers. Default false. */
  chargeWrongNumbers?: boolean;
  /** How many units a person could cut from a message without much work. Default 10. */
  smallEdit?: number;
  /** Override the limits, for gateways that count differently. */
  limits?: Partial<Record<SmsEncoding, SmsLimits>>;
}

export interface CampaignRow {
  /**
   * send: goes out. wrong: not a Bangladeshi mobile number. repeat: the same message to the same
   * number was already there. empty: no message.
   */
  status: "send" | "wrong" | "repeat" | "empty";
  /** 01712345678, when the number is right. */
  number?: string;
  wrong?: WrongNumberCode;
  /** Index of the first row with this number and message. */
  repeatOf?: number;
  /** The text to send. The same as given when nothing can be saved. */
  text: string;
  segments: number;
  segmentsAfter: number;
}

/** Messages that differ only in names, amounts and codes. */
export interface CampaignGroup {
  /** The shared text, with {…} where the messages differ. */
  pattern: string;
  /** One of the messages, and what to send in its place. */
  example: string;
  exampleAfter: string;
  /** Every change that was made in this group. */
  changes: SmsChange[];
  count: number;
  segments: number;
  segmentsAfter: number;
  cost: string;
  costAfter: string;
  saved: string;
  /** Rows that lose one more SMS when a person cuts this many units. Not part of `saved`. */
  smallEdit: { rows: number; units: number; saving: string } | undefined;
  /** Characters that keep an English message at the 70 character limit, such as an emoji. */
  blockers: string[];
}

export interface CampaignReport {
  rows: CampaignRow[];
  counts: { total: number; send: number; wrong: number; repeat: number; empty: number };
  /** Rows to send whose number is also in another row with a different message. */
  sameNumber: number;
  segments: { before: number; after: number };
  /** Taka, exact, two decimals. saved = byText + byRepeats + byWrong. */
  cost: {
    before: string;
    after: string;
    saved: string;
    savedPercent: string;
    byText: string;
    byRepeats: string;
    byWrong: string;
    /** What a person could still save by shortening some messages a little. Not part of saved. */
    bySmallEdits: string;
  };
  /** Rows to send, by the operator each prefix was issued to. Moved numbers cannot be seen. */
  operators: Partial<Record<Operator, number>>;
  /** The biggest saving first, then the biggest cost. */
  groups: CampaignGroup[];
}

const ZERO = make(0n, 1n);
const int = (n: number): Q => make(BigInt(n), 1n);
const money = (a: Q): string => toDecimal(a, 2, false);

function wrongNumber(input: string): WrongNumberCode {
  const s = toEnglishDigits(input.trim());
  if (s === "") return "empty";
  if (/^\d(\.\d+)?e\+?\d+$/i.test(s)) return "cut-by-excel";
  const digits = s.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return "letters";
  if (/^(\+|00)(?!880)/.test(digits)) return "foreign";
  const national = digits.replace(/^(\+|00)?880/, "0").replace(/^(?=1)/, "0");
  if (national.length < 11) return "too-short";
  return national.length > 11 ? "too-long" : "prefix";
}

/** The day of a date with or without a time, as it was written. */
const dayOf = (date: string): string =>
  date
    .trim()
    .replace(/[\sT,]*\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*([ap]m)?\s*(Z|[+-]\d{2}:?\d{2})?$/i, "");

const GAP = "{…}";

/** Joins the words that differ into one gap. */
const gaps = (words: readonly string[]): string[] =>
  words.filter((w, i) => w !== GAP || words[i - 1] !== GAP);

const wordCount = (list: readonly string[]): number => list.filter((w) => w !== GAP).length;

/** How many words two messages must share, in order, to count as one template. */
const enough = (a: readonly string[], b: readonly string[]): number =>
  Math.max(3, 0.6 * Math.max(wordCount(a), wordCount(b)));

/** The longest list of words that two messages share, with gaps between, or null if too different. */
function common(a: readonly string[], b: readonly string[]): string[] | null {
  const wide = b.length + 1;
  const best = new Uint16Array((a.length + 1) * wide);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i * wide + j] =
        a[i] === b[j] && a[i] !== GAP
          ? (best[(i + 1) * wide + j + 1] as number) + 1
          : Math.max(best[(i + 1) * wide + j] as number, best[i * wide + j + 1] as number);
  if ((best[0] as number) < enough(a, b)) return null;
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j] && a[i] !== GAP) {
      out.push(a[i] as string);
      i++;
      j++;
    } else {
      out.push(GAP);
      if ((best[(i + 1) * wide + j] as number) >= (best[i * wide + j + 1] as number)) i++;
      else j++;
    }
  }
  if (i < a.length || j < b.length) out.push(GAP);
  return gaps(out);
}

interface Pattern {
  words: string[];
  rows: number[];
}

/** Puts messages together that were made from one template. */
function findPatterns(messages: ReadonlyMap<string, number[]>): Pattern[] {
  // First the cheap step: amounts, dates and codes become gaps, and equal texts meet.
  const exact = new Map<string, Pattern>();
  for (const [text, rows] of messages) {
    const words = gaps(
      text
        .trim()
        .split(/\s+/)
        .slice(0, 400)
        .map((w) => (/[\d০-৯]/.test(w) ? GAP : w)),
    );
    const key = words.join(" ");
    const old = exact.get(key);
    if (old) for (const r of rows) old.rows.push(r);
    else exact.set(key, { words, rows: [...rows] });
  }
  // Then names: a text joins the first template that shares most of its words.
  const found: Pattern[] = [];
  const byStart = new Map<string, Pattern>();
  for (const p of [...exact.values()].sort((a, b) => b.rows.length - a.rows.length)) {
    let home: Pattern | undefined;
    // Most messages are like the last one with the same ending, so try that one first.
    const hint = byStart.get(p.words.slice(-2).join(" "));
    // A quick count first. Words that are missing cannot be shared, whatever their order.
    const known = new Set(p.words);
    for (const t of hint ? [hint, ...found.slice(0, MAX_TRIES)] : found.slice(0, MAX_TRIES)) {
      if (t.words.filter((w) => w !== GAP && known.has(w)).length < enough(t.words, p.words))
        continue;
      const shared = common(t.words, p.words);
      if (!shared) continue;
      t.words = shared;
      home = t;
      break;
    }
    if (home) for (const r of p.rows) home.rows.push(r);
    else {
      home = p;
      found.push(p);
    }
    byStart.set(p.words.slice(-2).join(" "), home);
  }
  return found;
}
/** Comparing with every template would take minutes when all messages differ. */
const MAX_TRIES = 60;

/**
 * Check a list of messages before it is sent, or a log of messages that were: what it costs, which
 * numbers are wrong, which rows are repeats, and a cheaper text with the same words.
 *
 * It checks how a number is written. It cannot know whether the number is in use.
 *
 * @example
 * checkCampaign([{ number: "01712345678", message: "Your bill is ৳500" }], {
 *   costPerSegment: { "GSM-7": "0.35", "UCS-2": "0.35" },
 * }).cost.before // "0.35"
 */
export function checkCampaign(
  messages: readonly CampaignMessage[],
  opts: CampaignOptions,
): CampaignReport {
  const prices = opts.costPerSegment;
  const priceOf = (e: SmsEncoding): Q => {
    const price = q(typeof prices === "object" ? prices[e] : prices);
    if (price.n < 0n) throw new RangeError("A price cannot be negative");
    return price;
  };
  const price: Record<SmsEncoding, Q> = { "GSM-7": priceOf("GSM-7"), "UCS-2": priceOf("UCS-2") };
  const costOf = (i: { segments: number; encoding: SmsEncoding }): Q =>
    mul(price[i.encoding], int(i.segments));
  const smallEdit = opts.smallEdit ?? 10;

  const plans = new Map<string, SmsPlan>();
  const planOf = (text: string): SmsPlan => {
    let plan = plans.get(text);
    if (!plan) {
      plan = optimizeSms(text, {
        costPerSegment: prices,
        ...(opts.limits !== undefined && { limits: opts.limits }),
      });
      plans.set(text, plan);
    }
    return plan;
  };

  const counts = { total: messages.length, send: 0, wrong: 0, repeat: 0, empty: 0 };
  const segments = { before: 0, after: 0 };
  const operators: Partial<Record<Operator, number>> = {};
  const seen = new Map<string, number>();
  const perNumber = new Map<string, number>();
  const toSend = new Map<string, number[]>();
  let byText = ZERO;
  let byRepeats = ZERO;
  let byWrong = ZERO;
  let after = ZERO;

  const rows = messages.map(({ number, message, date }, i): CampaignRow => {
    const plan = planOf(message);
    const row: CampaignRow = {
      status: "send",
      text: plan.text,
      segments: plan.before.segments,
      segmentsAfter: 0,
    };
    if (message.trim() === "") {
      counts.empty++;
      return { ...row, status: "empty", text: "", segments: 0 };
    }
    let phone;
    try {
      phone = parsePhone(number);
    } catch {
      counts.wrong++;
      if (opts.chargeWrongNumbers) {
        byWrong = add(byWrong, costOf(plan.before));
        segments.before += row.segments;
      }
      return { ...row, status: "wrong", wrong: wrongNumber(number) };
    }
    row.number = phone.national;
    segments.before += row.segments;
    const key = [phone.national, dayOf(date ?? ""), message.trim()].join("\n");
    const first = seen.get(key);
    if (first !== undefined) {
      counts.repeat++;
      byRepeats = add(byRepeats, costOf(plan.before));
      return { ...row, status: "repeat", repeatOf: first };
    }
    seen.set(key, i);
    counts.send++;
    perNumber.set(phone.national, (perNumber.get(phone.national) ?? 0) + 1);
    operators[phone.operator] = (operators[phone.operator] ?? 0) + 1;
    row.segmentsAfter = plan.after.segments;
    segments.after += row.segmentsAfter;
    byText = add(byText, sub(costOf(plan.before), costOf(plan.after)));
    after = add(after, costOf(plan.after));
    const same = toSend.get(message);
    if (same) same.push(i);
    else toSend.set(message, [i]);
    return row;
  });

  let bySmallEdits = ZERO;
  const groups = findPatterns(toSend).map(({ words, rows: members }) => {
    let cost = ZERO;
    let costAfter = ZERO;
    let saving = ZERO;
    const edit = { rows: 0, units: 0 };
    const total = { before: 0, after: 0 };
    const changes = new Map<string, SmsChange>();
    const blockers = new Set<string>();
    let example: string | undefined;
    for (const i of members) {
      const message = (messages[i] as CampaignMessage).message;
      const plan = planOf(message);
      cost = add(cost, costOf(plan.before));
      costAfter = add(costAfter, costOf(plan.after));
      total.before += plan.before.segments;
      total.after += plan.after.segments;
      if (plan.changes.length > 0) example ??= message;
      for (const c of plan.changes) {
        const old = changes.get(c.code + c.from);
        if (old) old.count += c.count;
        else changes.set(c.code + c.from, { ...c });
      }
      for (const b of plan.blockers) blockers.add(b);
      if (plan.unitsToNextSaving > 0 && plan.unitsToNextSaving <= smallEdit) {
        edit.rows++;
        edit.units = Math.max(edit.units, plan.unitsToNextSaving);
        saving = add(saving, price[plan.after.encoding]);
      }
    }
    bySmallEdits = add(bySmallEdits, saving);
    example ??= (messages[members[0] as number] as CampaignMessage).message;
    const saved = sub(cost, costAfter);
    const group: CampaignGroup = {
      pattern: members.length === 1 ? example : words.join(" "),
      example,
      exampleAfter: planOf(example).text,
      changes: [...changes.values()],
      count: members.length,
      segments: total.before,
      segmentsAfter: total.after,
      cost: money(cost),
      costAfter: money(costAfter),
      saved: money(saved),
      smallEdit: edit.rows > 0 ? { ...edit, saving: money(saving) } : undefined,
      blockers: [...blockers],
    };
    return group;
  });
  groups.sort((x, y) => Number(y.saved) - Number(x.saved) || Number(y.cost) - Number(x.cost));

  const saved = add(add(byText, byRepeats), byWrong);
  const before = add(after, saved);
  let sameNumber = 0;
  for (const n of perNumber.values()) if (n > 1) sameNumber += n;
  return {
    rows,
    counts,
    sameNumber,
    segments,
    cost: {
      before: money(before),
      after: money(after),
      saved: money(saved),
      savedPercent:
        before.n === 0n
          ? "0.0"
          : toDecimal(make(saved.n * before.d * 100n, saved.d * before.n), 1, false),
      byText: money(byText),
      byRepeats: money(byRepeats),
      byWrong: money(byWrong),
      bySmallEdits: money(bySmallEdits),
    },
    operators,
    groups,
  };
}

/** Which columns hold what, by looking at the cells. An index is undefined when none fits. */
export interface CampaignColumns {
  /** False when the first row is already data. */
  header: boolean;
  number: number | undefined;
  message: number | undefined;
  date: number | undefined;
}

const isPhone = (s: string): boolean => {
  try {
    return parsePhone(s) !== undefined;
  } catch {
    return false;
  }
};

/** Guess the columns of a sheet. Always let a person change the guess. */
export function guessCampaignColumns(table: readonly (readonly string[])[]): CampaignColumns {
  const head = table[0] ?? [];
  const header = !head.some(isPhone);
  const body = table.slice(header ? 1 : 0, 200);
  const width = Math.max(0, ...table.slice(0, 200).map((r) => r.length));
  const best = (score: (cells: string[], title: string) => number): number | undefined => {
    let at: number | undefined;
    let top = 0;
    for (let c = 0; c < width; c++) {
      const cells = body.map((r) => r[c] ?? "").filter((s) => s.trim() !== "");
      if (cells.length === 0) continue;
      const s = score(cells, header ? (head[c] ?? "") : "");
      if (s > top) {
        top = s;
        at = c;
      }
    }
    return at;
  };
  const share = (cells: string[], test: (s: string) => boolean): number =>
    cells.filter(test).length / cells.length;
  const number = best((cells) => {
    const s = share(cells, isPhone);
    return s >= 0.3 ? s : 0;
  });
  const message = best((cells, title) => {
    const long = cells.reduce((n, s) => n + s.length, 0) / cells.length;
    const named = /message|sms|text|body|content|বার্তা|মেসেজ/i.test(title);
    return share(cells, (s) => /\p{L}.*\s.*\p{L}/su.test(s)) >= 0.5 && (named || long >= 25)
      ? long * (named ? 4 : 1)
      : 0;
  });
  const date = best((cells, title) =>
    /date|time|sent|day|তারিখ|সময়|সময়/i.test(title)
      ? share(cells, (s) => /[\d০-৯].*[-/. :].*[\d০-৯]/.test(s))
      : 0,
  );
  return { header, number, message, date };
}
