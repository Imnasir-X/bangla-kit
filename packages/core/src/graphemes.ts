import { parseClusters } from "./internal/clusters.js";
import { ZWJ } from "./internal/bn-chars.js";

const MARK = /^\p{M}$/u;
const PICTO = /^\p{Extended_Pictographic}$/u;
const EMOJI_MOD = /^\p{Emoji_Modifier}$/u;
const REGIONAL = /^\p{Regional_Indicator}$/u;
const VARIATION = /^[\uFE00-\uFE0F]$/u;
const TAG = /^[\u{E0020}-\u{E007F}]$/u;

/**
 * Split text into user-perceived characters. Bangla conjuncts (ক্ষ), vowel signs and
 * ঁ ং ঃ stay with their letter, and emoji sequences (flags, families, skin tones) stay whole.
 * Does not use Intl.Segmenter, whose handling of Bangla conjuncts differs between runtimes.
 * Joining the result always gives back the input.
 */
export function splitGraphemes(input: string): string[] {
  if (typeof input !== "string") throw new TypeError("splitGraphemes expects a string");
  const out: string[] = [];
  let regionalRun = 0;
  for (const cl of parseClusters(input)) {
    if (cl.kind !== "other") {
      out.push(cl.text);
      regionalRun = 0;
      continue;
    }
    const ch = cl.text;
    const prev = out[out.length - 1];
    let join = false;
    if (prev !== undefined) {
      const last = [...prev].pop() as string;
      if (MARK.test(ch) || ch === ZWJ || VARIATION.test(ch) || EMOJI_MOD.test(ch) || TAG.test(ch)) {
        join = true;
      } else if (last === ZWJ && PICTO.test(ch)) {
        join = true;
      } else if (REGIONAL.test(ch) && regionalRun % 2 === 1) {
        join = true;
      } else if (last === "\r" && ch === "\n") {
        join = true;
      }
    }
    regionalRun = REGIONAL.test(ch) ? regionalRun + 1 : 0;
    if (join) out[out.length - 1] = (prev as string) + ch;
    else out.push(ch);
  }
  return out;
}

/** Number of user-perceived characters: graphemeLength("ক্ষমা") is 2, while .length is 5. */
export function graphemeLength(input: string): number {
  return splitGraphemes(input).length;
}

export interface TruncateOptions {
  /** Appended when the text is cut. Default "…". */
  ellipsis?: string;
}

/**
 * Cut text to at most `max` user-perceived characters (the ellipsis included), never in the
 * middle of a conjunct, vowel sign or emoji.
 *
 * @example truncateText("ক্ষমাপ্রার্থী", 3) // "ক্ষমা…" (2 characters plus the ellipsis)
 */
export function truncateText(input: string, max: number, opts: TruncateOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("truncateText expects a string");
  if (!Number.isInteger(max) || max < 1)
    throw new RangeError("max must be an integer of 1 or more");
  const parts = splitGraphemes(input);
  if (parts.length <= max) return input;
  const ellipsis = opts.ellipsis ?? "…";
  const room = max - graphemeLength(ellipsis);
  if (room < 1) return parts.slice(0, max).join("");
  return parts.slice(0, room).join("").trimEnd() + ellipsis;
}
