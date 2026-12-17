import { q, mul, toDecimal } from "./internal/rational.js";
import type { NumericInput } from "./parse.js";

/** The 127 printable positions of the GSM 03.38 basic table (the ESC position is left out). */
export const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅå" +
  "Δ_ΦΓΛΩΠΨΣΘΞÆæßÉ" +
  " !\"#¤%&'()*+,-./" +
  "0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§" +
  "¿abcdefghijklmnopqrstuvwxyzäöñüà";

/** Characters in the GSM extension table. Each takes two septets (escape plus the character). */
export const GSM7_EXTENDED = "\f^{}\\[~]|€";

const BASIC = new Set(GSM7_BASIC);
const EXTENDED = new Set(GSM7_EXTENDED);

export type SmsEncoding = "GSM-7" | "UCS-2";

export interface SmsLimits {
  /** Units that fit in a single message. */
  single: number;
  /** Units per part when a message is split into several. */
  multi: number;
}

export interface SmsInfoOptions {
  /** auto (default) picks GSM-7 when every character fits, otherwise UCS-2. */
  encoding?: "auto" | "gsm7" | "ucs2";
  /** Price of one segment, in taka. With it, the result includes the total cost. */
  costPerSegment?: NumericInput;
  /** Number of recipients, multiplies the cost. Default 1. */
  recipients?: number;
  /** Override the limits, for gateways that count differently. */
  limits?: Partial<Record<SmsEncoding, SmsLimits>>;
  /** Include the text of each segment. Default false. */
  parts?: boolean;
}

export interface SmsInfo {
  encoding: SmsEncoding;
  /** Code points, so an emoji is 1. */
  characters: number;
  /** Septets for GSM-7, UTF-16 code units for UCS-2. */
  units: number;
  segments: number;
  /** The most units one segment can hold, given how many segments there are. */
  perSegment: number;
  /** Units still free in the last segment. */
  remaining: number;
  /** Characters that are not in the GSM tables, in order of first appearance. */
  nonGsmChars: string[];
  /** Total cost in taka (2 decimals), when costPerSegment is given. */
  cost?: string;
  /** The text of each segment, when parts is true. */
  parts?: string[];
}

const DEFAULT_LIMITS: Record<SmsEncoding, SmsLimits> = {
  "GSM-7": { single: 160, multi: 153 },
  "UCS-2": { single: 70, multi: 67 },
};

function checkLimits(l: SmsLimits): void {
  if (!Number.isInteger(l.single) || !Number.isInteger(l.multi) || l.single < 1 || l.multi < 2) {
    throw new RangeError("limits need whole numbers: single 1 or more, multi 2 or more");
  }
}

/**
 * Count the SMS segments a message needs, and what it costs. Bangla text always needs UCS-2:
 * 70 characters in one SMS, 67 per part when split. English text in the GSM alphabet gets 160
 * and 153. A single character outside that alphabet (a curly quote, ৳, an emoji) switches the
 * whole message to UCS-2. Based on 3GPP TS 23.038 and 23.040. Some gateways count differently:
 * pass `limits` for them.
 *
 * @example smsInfo("আপনার OTP: 1234").segments // 1
 * @example smsInfo("Tk 500 ৳").encoding // "UCS-2"
 */
export function smsInfo(text: string, opts: SmsInfoOptions = {}): SmsInfo {
  if (typeof text !== "string") throw new TypeError("smsInfo expects a string");
  const mode = opts.encoding ?? "auto";
  if (mode !== "auto" && mode !== "gsm7" && mode !== "ucs2") {
    throw new RangeError(`Unknown encoding "${String(mode)}", use auto, gsm7 or ucs2`);
  }
  const recipients = opts.recipients ?? 1;
  if (!Number.isInteger(recipients) || recipients < 1) {
    throw new RangeError("recipients must be a whole number of 1 or more");
  }
  const chars = [...text];
  const nonGsm = [...new Set(chars.filter((c) => !BASIC.has(c) && !EXTENDED.has(c)))];
  if (mode === "gsm7" && nonGsm.length > 0) {
    throw new RangeError(
      `"${nonGsm[0]}" is not in the GSM-7 alphabet, so the message cannot be GSM-7`,
    );
  }
  const encoding: SmsEncoding =
    mode === "gsm7" || (mode === "auto" && nonGsm.length === 0) ? "GSM-7" : "UCS-2";
  const limits = { ...DEFAULT_LIMITS[encoding], ...opts.limits?.[encoding] };
  checkLimits(limits);
  const width = (c: string): number =>
    encoding === "GSM-7" ? (EXTENDED.has(c) ? 2 : 1) : c.length;
  const units = chars.reduce((n, c) => n + width(c), 0);

  const parts: string[] = [];
  if (units > limits.single) {
    let current = "";
    let used = 0;
    for (const c of chars) {
      if (used + width(c) > limits.multi) {
        parts.push(current);
        current = "";
        used = 0;
      }
      current += c;
      used += width(c);
    }
    parts.push(current);
  } else if (chars.length > 0) {
    parts.push(text);
  }
  const multi = parts.length > 1;
  const lastUnits = multi
    ? [...(parts[parts.length - 1] as string)].reduce((n, c) => n + width(c), 0)
    : units;
  const perSegment = multi ? limits.multi : limits.single;
  const info: SmsInfo = {
    encoding,
    characters: chars.length,
    units,
    segments: parts.length,
    perSegment,
    remaining: perSegment - lastUnits,
    nonGsmChars: encoding === "GSM-7" ? [] : nonGsm,
  };
  if (opts.costPerSegment !== undefined) {
    const total = mul(mul(q(opts.costPerSegment), q(parts.length)), q(recipients));
    info.cost = toDecimal(total, 2, false);
  }
  if (opts.parts) info.parts = parts;
  return info;
}
