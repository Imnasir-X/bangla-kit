import { detectBanglaEncoding } from "./bijoy.js";
import { add, mul, q, sub, toDecimal } from "./internal/rational.js";
import type { Q } from "./internal/rational.js";
import type { NumericInput } from "./parse.js";
import { parsePhone } from "./phone.js";
import type { SmsEncoding, SmsLimits } from "./sms.js";
import { optimizeSms } from "./sms-optimize.js";
import type { SmsChange } from "./sms-optimize.js";

export interface SmsCampaignRow {
  /** The message. */
  text: string;
  /** The number it goes to, written in any common way. Leave it out for a list of messages only. */
  phone?: string;
  /** How many people get this message. Default 1. */
  recipients?: number;
}

export type SmsCampaignIssueCode =
  /** The row has no message. It is left out of the totals. */
  | "no-text"
  /** The phone is missing or is not a Bangladeshi mobile number. It is left out of the totals. */
  | "bad-phone"
  /** The same message to the same number is higher up in the list. */
  | "duplicate"
  /** The same number gets another message higher up. That may be on purpose. */
  | "same-phone"
  /** The message still has a blank to fill in, such as {name}, so its real length will differ. */
  | "placeholder"
  /** The message looks like old Bijoy text. A phone would show gibberish. */
  | "bijoy";

export interface SmsCampaignIssue {
  code: SmsCampaignIssueCode;
  /** The row that came first, for duplicate and same-phone. Rows count from 0. */
  row?: number;
  /** The blanks that were found, for placeholder. */
  found?: string[];
}

export interface SmsCampaignLine {
  /** Position in the input, from 0. */
  row: number;
  text: string;
  /** 01712345678, when the row had a valid number. */
  phone?: string;
  recipients: number;
  encoding: SmsEncoding;
  /** SMS that one person gets, as written. */
  segments: number;
  /** The cheaper text. Equal to `text` when nothing can be saved. */
  newText: string;
  newEncoding: SmsEncoding;
  newSegments: number;
  changes: SmsChange[];
  /** Characters to cut by hand from the new text to save one more SMS. */
  unitsToNextSaving: number;
  /** For all recipients of the row, in taka. Only with prices, and only for rows that count. */
  cost?: string;
  newCost?: string;
  /** False when the row cannot be sent: no message, or a bad number. */
  counted: boolean;
  issues: SmsCampaignIssue[];
}

export interface SmsCampaignTotals {
  /** Rows that can be sent. */
  rows: number;
  recipients: number;
  /** SMS to pay for when the list is sent as it is. */
  sms: number;
  /** SMS left after the cheaper texts, and after dropping duplicates. */
  newSms: number;
  /** In taka, with two decimals. Only when prices are given. */
  cost?: string;
  newCost?: string;
  saved?: string;
  /** The two parts of `saved`: cheaper texts, and duplicates that are not sent. */
  savedByText?: string;
  savedByDuplicates?: string;
}

export interface SmsCampaign {
  lines: SmsCampaignLine[];
  totals: SmsCampaignTotals;
  /** How many rows have each issue. */
  issues: Record<SmsCampaignIssueCode, number>;
}

export interface SmsCampaignOptions {
  /** Price of one SMS part in taka: one price, or a price for each encoding. */
  costPerSegment?: NumericInput | Record<SmsEncoding, NumericInput>;
  /** Override the limits, for gateways that count differently. */
  limits?: Partial<Record<SmsEncoding, SmsLimits>>;
  /** Check the phone of every row. Default: when at least one row has a phone. */
  phones?: boolean;
}

/** {name}, {{ name }}, [Name], <name>, %name% and #name#. */
const BLANK =
  /\{\{?\s*[\p{L}\p{M}_][^{}\n]{0,30}\}?\}|\[[\p{L}\p{M}_][^[\]\n]{0,30}\]|<[\p{L}\p{M}_][^<>\n]{0,30}>|%[A-Za-z_]\w{0,30}%|#[A-Za-z_]\w{0,30}#/gu;

/**
 * Check a whole SMS campaign before it is sent: the SMS count and cost of each message, a cheaper
 * text with the same words, numbers that are not valid, and people who would get a message twice.
 *
 * Rows that cannot be sent are left out of both totals, so they never add to the saving.
 *
 * @example
 * const c = checkSmsCampaign(
 *   [{ text: "Your bill is ৳500", phone: "01712345678" }],
 *   { costPerSegment: "0.35" },
 * );
 * c.totals.saved
 */
export function checkSmsCampaign(
  rows: readonly SmsCampaignRow[],
  opts: SmsCampaignOptions = {},
): SmsCampaign {
  if (!Array.isArray(rows)) throw new TypeError("checkSmsCampaign expects a list of rows");
  const prices = opts.costPerSegment;
  const price: Record<SmsEncoding, Q> | undefined =
    prices === undefined
      ? undefined
      : typeof prices === "object"
        ? { "GSM-7": q(prices["GSM-7"]), "UCS-2": q(prices["UCS-2"]) }
        : { "GSM-7": q(prices), "UCS-2": q(prices) };
  const phones = opts.phones ?? rows.some((r) => (r.phone ?? "").trim() !== "");
  const zero = q(0);
  const costOf = (encoding: SmsEncoding, sms: number): Q =>
    price ? mul(price[encoding], q(sms)) : zero;
  const taka = (v: Q): string => toDecimal(v, 2, false);

  // Many rows carry the same text. Work each one out once.
  const known = new Map<string, Omit<SmsCampaignLine, "row" | "recipients" | "counted">>();
  const measure = (text: string): Omit<SmsCampaignLine, "row" | "recipients" | "counted"> => {
    const old = known.get(text);
    if (old) return old;
    const plan = optimizeSms(text, {
      // Costs are rounded to two decimals. A large count keeps small price differences visible.
      ...(prices !== undefined && { costPerSegment: prices, recipients: 1_000_000 }),
      ...(opts.limits !== undefined && { limits: opts.limits }),
    });
    const issues: SmsCampaignIssue[] = [];
    const found = [...new Set(text.match(BLANK) ?? [])];
    if (found.length > 0) issues.push({ code: "placeholder", found });
    if (detectBanglaEncoding(text).encoding === "bijoy") issues.push({ code: "bijoy" });
    const line = {
      text,
      encoding: plan.before.encoding,
      segments: plan.before.segments,
      newText: plan.text,
      newEncoding: plan.after.encoding,
      newSegments: plan.after.segments,
      changes: plan.changes,
      unitsToNextSaving: plan.unitsToNextSaving,
      issues,
    };
    known.set(text, line);
    return line;
  };

  const issues: Record<SmsCampaignIssueCode, number> = {
    "no-text": 0,
    "bad-phone": 0,
    duplicate: 0,
    "same-phone": 0,
    placeholder: 0,
    bijoy: 0,
  };
  const firstByPhone = new Map<string, number>();
  const firstByBoth = new Map<string, number>();
  const count = { rows: 0, recipients: 0, sms: 0, newSms: 0 };
  let cost = zero;
  let textCost = zero; // every row sent, with the cheaper texts
  let newCost = zero; // and without the duplicates

  const lines = rows.map((r, row): SmsCampaignLine => {
    if (typeof r?.text !== "string") throw new TypeError(`Row ${row} has no text`);
    const recipients = r.recipients ?? 1;
    if (!Number.isSafeInteger(recipients) || recipients < 0)
      throw new RangeError(`Row ${row}: recipients must be a whole number of 0 or more`);
    const m = measure(r.text);
    const line: SmsCampaignLine = {
      row,
      ...m,
      recipients,
      counted: true,
      issues: [...m.issues],
    };
    if (r.text.trim() === "") {
      line.counted = false;
      line.issues.push({ code: "no-text" });
    }
    if (phones) {
      try {
        line.phone = parsePhone(r.phone ?? "").national;
      } catch {
        line.counted = false;
        line.issues.push({ code: "bad-phone" });
      }
    }
    let repeat = false;
    if (line.counted && line.phone !== undefined) {
      const both = `${line.phone} ${r.text.trim()}`;
      const same = firstByBoth.get(both);
      const other = firstByPhone.get(line.phone);
      if (same !== undefined) {
        repeat = true;
        line.issues.push({ code: "duplicate", row: same });
      } else if (other !== undefined) line.issues.push({ code: "same-phone", row: other });
      if (same === undefined) firstByBoth.set(both, row);
      if (other === undefined) firstByPhone.set(line.phone, row);
    }
    if (line.counted) {
      const now = costOf(line.encoding, line.segments * recipients);
      const then = costOf(line.newEncoding, line.newSegments * recipients);
      count.rows++;
      count.recipients += recipients;
      count.sms += line.segments * recipients;
      cost = add(cost, now);
      textCost = add(textCost, then);
      if (!repeat) {
        count.newSms += line.newSegments * recipients;
        newCost = add(newCost, then);
      }
      if (price) {
        line.cost = taka(now);
        line.newCost = taka(repeat ? zero : then);
      }
    }
    for (const i of line.issues) issues[i.code]++;
    return line;
  });

  return {
    lines,
    totals: {
      ...count,
      ...(price && {
        cost: taka(cost),
        newCost: taka(newCost),
        saved: taka(sub(cost, newCost)),
        savedByText: taka(sub(cost, textCost)),
        savedByDuplicates: taka(sub(textCost, newCost)),
      }),
    },
    issues,
  };
}
