import type { NumericInput } from "./parse.js";
import { cmp, q } from "./internal/rational.js";
import { smsInfo, GSM7_BASIC, GSM7_EXTENDED } from "./sms.js";
import type { SmsEncoding, SmsInfo, SmsLimits } from "./sms.js";

/** Characters that force a whole English message to the 70 character limit, and a plain twin. */
export const SMS_PLAIN: Readonly<Record<string, string>> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201B": "'",
  "\u2032": "'",
  "\u00B4": "'",
  "`": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2033": '"',
  "\u00AB": '"',
  "\u00BB": '"',
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
  "\u2022": "-",
  "\u00B7": "-",
  "\u2026": "...",
  "\u00D7": "x",
  "\u2044": "/",
  "\u2122": "(TM)",
  "\u00AE": "(R)",
  "\u00A9": "(C)",
  "\u2192": "->",
  "\t": " ",
  "\u00A0": " ",
  "\u2002": " ",
  "\u2003": " ",
  "\u2007": " ",
  "\u2009": " ",
  "\u200A": " ",
  "\u202F": " ",
  "\u3000": " ",
};

/** Characters nobody can see. */
export const SMS_HIDDEN = "\u200B\u200E\u200F\u2060\uFEFF\u00AD\u202A\u202B\u202C\u202D\u202E";

/** Bangla letters stored as two characters, and the same letter stored as one. They look alike. */
export const SMS_COMPACT: Readonly<Record<string, string>> = {
  "\u09A1\u09BC": "\u09DC",
  "\u09A2\u09BC": "\u09DD",
  "\u09AF\u09BC": "\u09DF",
  "\u09C7\u09BE": "\u09CB",
  "\u09C7\u09D7": "\u09CC",
};

export type SmsChangeCode =
  /** A curly quote, long dash or similar became its plain keyboard twin. */
  | "plain"
  /** An invisible character was removed. */
  | "hidden"
  /** Extra spaces or blank lines were removed. */
  | "space"
  /** A Bangla letter stored as two characters is now one. It looks the same. */
  | "compact"
  /** ৳ became Tk. */
  | "taka";

export interface SmsChange {
  code: SmsChangeCode;
  /** What was in the message. */
  from: string;
  /** What replaced it. Empty when it was removed. */
  to: string;
  count: number;
}

export interface SmsPlan {
  /** The message as given. */
  before: SmsInfo;
  /** The message to send. Equal to the input when nothing can be saved. */
  text: string;
  after: SmsInfo;
  changes: SmsChange[];
  /** Segments saved for one recipient. */
  savedSegments: number;
  /** Units to cut from the new text to save one more segment. 0 when it is one segment already. */
  unitsToNextSaving: number;
  /**
   * Characters that still make an English message Unicode, such as an emoji or a Bangla digit, so a
   * person can decide to drop them. Empty when the text is GSM-7 or has Bangla letters.
   */
  blockers: string[];
}

export interface OptimizeSmsOptions {
  /** Price of one segment in taka: one price, or a price for each encoding. */
  costPerSegment?: NumericInput | Partial<Record<SmsEncoding, NumericInput>>;
  /** Number of recipients, multiplies the cost. Default 1. */
  recipients?: number;
  /** Override the limits, for gateways that count differently. */
  limits?: Partial<Record<SmsEncoding, SmsLimits>>;
}

const GSM = new Set(GSM7_BASIC + GSM7_EXTENDED);
/**
 * Make a message cheaper to send without changing what it says. It replaces characters that force
 * Unicode with their plain twins, writes ৳ as Tk when that helps, and removes invisible characters
 * and extra spaces. Words, numbers and Bangla text are never changed.
 *
 * If the changes would not save a segment or money, the message comes back as it was.
 *
 * @example
 * optimizeSms("Your bill is ৳500 – pay by Sunday").after.encoding // "GSM-7"
 */
export function optimizeSms(text: string, opts: OptimizeSmsOptions = {}): SmsPlan {
  const prices = opts.costPerSegment;
  const price = (e: SmsEncoding): NumericInput | undefined =>
    typeof prices === "object" ? prices[e] : prices;
  const measure = (t: string): SmsInfo => {
    const base = {
      ...(opts.recipients !== undefined && { recipients: opts.recipients }),
      ...(opts.limits !== undefined && { limits: opts.limits }),
    };
    const info = smsInfo(t, base);
    const cost = price(info.encoding);
    return cost === undefined ? info : smsInfo(t, { ...base, costPerSegment: cost });
  };
  const before = measure(text);

  const found = new Map<string, SmsChange>();
  const note = (code: SmsChangeCode, from: string, to: string): void => {
    const key = code + from;
    const old = found.get(key);
    if (old) old.count++;
    else found.set(key, { code, from, to, count: 1 });
  };

  // Only swap characters when every one of them can go. A message with Bangla or an emoji stays
  // Unicode, so changing its quotes would alter the text and save nothing.
  const chars = [...text];
  const visible = chars.filter((c) => !SMS_HIDDEN.includes(c));
  const blockers = [
    ...new Set(visible.filter((c) => !GSM.has(c) && SMS_PLAIN[c] === undefined && c !== "৳")),
  ];
  let out = "";
  chars.forEach((c, i) => {
    const pair = SMS_COMPACT[chars[i - 1] + c];
    if (pair !== undefined) {
      note("compact", chars[i - 1] + c, pair);
      out = out.slice(0, -1) + pair;
    } else if (SMS_HIDDEN.includes(c)) note("hidden", c, "");
    else if (blockers.length === 0 && c === "৳") {
      const to = chars[i + 1] === " " ? "Tk" : "Tk ";
      note("taka", c, "Tk");
      out += (i > 0 && /[A-Za-z0-9]/.test(chars[i - 1] as string) ? " " : "") + to;
    } else if (blockers.length === 0 && !GSM.has(c) && SMS_PLAIN[c] !== undefined) {
      const to = SMS_PLAIN[c];
      note("plain", c, to);
      out += to;
    } else out += c;
  });
  out = out
    .replace(/[ \t]+(?=\r?\n|$)/g, (m) => (note("space", m, ""), ""))
    .replace(/^\s+/, (m) => (note("space", m, ""), ""))
    .replace(/ {2,}/g, (m) => (note("space", m, " "), " "))
    .replace(/(\r?\n){3,}/g, (m) => (note("space", m, "\n\n"), "\n\n"))
    .replace(/\s+$/, (m) => (note("space", m, ""), ""));

  let after = measure(out);
  const cheaper =
    before.cost !== undefined && after.cost !== undefined
      ? cmp(q(after.cost), q(before.cost)) < 0
      : after.segments < before.segments;
  let changes = [...found.values()];
  if (!cheaper) {
    out = text;
    after = before;
    changes = [];
  }
  let unitsToNextSaving = 0;
  if (after.segments > 1) {
    const limits = opts.limits?.[after.encoding];
    const single = limits?.single ?? (after.encoding === "GSM-7" ? 160 : 70);
    unitsToNextSaving =
      after.segments === 2 ? after.units - single : after.perSegment - after.remaining;
  }
  return {
    before,
    text: out,
    after,
    changes,
    savedSegments: before.segments - after.segments,
    unitsToNextSaving,
    blockers:
      after.encoding === "UCS-2" && !blockers.some((c) => c >= "\u0985" && c <= "\u09B9")
        ? blockers
        : [],
  };
}
