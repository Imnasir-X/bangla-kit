import { toEnglishDigits } from "./digits.js";
import { normalizeBangla } from "./health.js";
import { parseClusters } from "./internal/clusters.js";
import { romanize } from "./romanize.js";

export interface SlugifyOptions {
  /** Longest slug in UTF-16 units, at least 1. Default 80. */
  maxLength?: number;
  separator?: "-" | "_";
  /** Keep Bangla letters instead of romanising (for URLs that allow Unicode). Default false. */
  keepBangla?: boolean;
  /** Slugs already taken: a collection or a function. A taken slug gets -2, -3 ... */
  existing?: Iterable<string> | ((slug: string) => boolean);
  /** Passed to romanize. Default true. */
  dictionary?: boolean;
}

function cut(s: string, max: number, sep: string): string {
  let out = s;
  if (s.length > max) {
    const at = s.lastIndexOf(sep, max);
    if (at > 0) {
      out = s.slice(0, at);
    } else {
      let end = 0;
      for (const c of parseClusters(s)) {
        if (c.end > max) break;
        end = c.end;
      }
      out = s.slice(0, end);
    }
  }
  return out.replace(new RegExp(`[${sep}\\u200D]+$`), "");
}

/**
 * Make a URL-safe slug from Bangla or mixed text. Bangla is romanised (simple scheme), the rest is
 * lowercased, and everything else becomes the separator. With `existing`, a taken slug gets -2, -3 ...
 * Throws RangeError when nothing is left to slug.
 *
 * @example slugify("আমার সোনার বাংলা") // "amar-sonar-bangla"
 * @example slugify("ঢাকার খবর", { keepBangla: true }) // "ঢাকার-খবর"
 */
export function slugify(input: string, opts: SlugifyOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("slugify expects a string");
  const max = opts.maxLength ?? 80;
  if (!Number.isInteger(max) || max < 1)
    throw new RangeError("maxLength must be a whole number of at least 1");
  const sep = opts.separator ?? "-";
  if (sep !== "-" && sep !== "_") throw new RangeError(`Unknown separator "${String(sep)}"`);

  let s: string;
  if (opts.keepBangla) {
    s = toEnglishDigits(normalizeBangla(input).toLowerCase())
      .replace(/\u200C/g, "")
      .replace(/\u200D(?!\u09CD)/g, "")
      .replace(/[^\p{L}\p{M}\p{N}\u200D]+/gu, sep);
  } else {
    s = romanize(input, { dictionary: opts.dictionary })
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, sep);
  }
  s = s.replace(new RegExp(`^[${sep}\\u200D]+|[${sep}\\u200D]+$`, "g"), "");
  const before = s;
  s = cut(s, max, sep);
  if (s === "" && before !== "")
    throw new RangeError("maxLength is smaller than the first letter cluster");
  if (s === "") throw new RangeError("Nothing to slug: the text has no letters or digits");

  const taken = opts.existing;
  if (taken === undefined) return s;
  const isTaken =
    typeof taken === "function"
      ? taken
      : (
          (set) => (x: string) =>
            set.has(x)
        )(new Set(taken));
  if (!isTaken(s)) return s;
  for (let n = 2; n <= 10_001; n++) {
    const suffix = `${sep}${n}`;
    if (suffix.length >= max) throw new RangeError("maxLength is too small to make a unique slug");
    const candidate = cut(s, max - suffix.length, sep) + suffix;
    if (!isTaken(candidate)) return candidate;
  }
  throw new RangeError("Could not find a free slug after 10,000 tries");
}
