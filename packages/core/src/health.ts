import { graphemeLength } from "./graphemes.js";
import {
  BIDI_CHARS,
  HASANTA,
  INVISIBLE_CHARS,
  KHANDA_TA,
  NBSP_CHARS,
  NUKTA,
  PREBASE_KARS,
  RA,
  TA,
  YA,
  ZWJ,
  ZWNJ,
  isBnDigit,
  isBnWordChar,
  isConsonant,
  isIndepVowel,
  isInBnBlock,
  isKar,
  isModifier,
} from "./internal/bn-chars.js";

export type BanglaIssueCode =
  | "NOT_NFC"
  | "INVISIBLE_CHAR"
  | "NBSP"
  | "BIDI_CONTROL"
  | "DANGLING_SIGN"
  | "VISUAL_ORDER"
  | "DOUBLE_SIGN"
  | "DOUBLE_HASANTA"
  | "ORPHAN_NUKTA"
  | "MIXED_NUKTA"
  | "LEGACY_KHANDA_TA"
  | "FINAL_TA_HASANTA"
  | "MISPLACED_JOINER"
  | "REPH_ON_YA"
  | "MIXED_DIGITS"
  | "CONFUSABLE";

export type IssueSeverity = "error" | "warning" | "info";

export interface BanglaIssue {
  code: BanglaIssueCode;
  severity: IssueSeverity;
  /** UTF-16 offset in the original input. */
  index: number;
  /** Length in UTF-16 units. */
  length: number;
  /** The offending slice of the input. */
  text: string;
  /** One English sentence. */
  message: string;
  /** Replacement for the slice, when a safe fix exists. */
  fix?: string;
}

export interface BanglaReport {
  /** True when there are no errors and no warnings (info notes are allowed). */
  ok: boolean;
  issues: BanglaIssue[];
  stats: {
    graphemes: number;
    banglaLetters: number;
    latinLetters: number;
    bnDigits: number;
    enDigits: number;
  };
}

export interface NormalizeBanglaOptions {
  /**
   * "nfc" (default) writes ড় as ড + nukta, as String.normalize does. "precomposed" writes the single
   * code points U+09DC, U+09DD and U+09DF, so the result is deliberately not NFC.
   */
  nukta?: "nfc" | "precomposed";
  /** "fix-legacy" (default) fixes ত + hasanta + ZWJ. "fix-all" also turns a word-final ত্ into ৎ. */
  khandaTa?: "fix-legacy" | "fix-all";
  /** Convert every digit to this script. Default leaves digits alone. */
  digits?: "bn" | "en";
  /** Move vowel signs that were written before their consonant (PDF order). Default true. */
  visualOrder?: boolean;
}

type Raw = Omit<BanglaIssue, "text">;
type Rule = (s: string) => Raw[];

const skippable = (c: string): boolean => INVISIBLE_CHARS.has(c) || BIDI_CHARS.has(c);

/** A joiner that is not next to a hasanta inside Bangla text is a mistake, and gets removed. */
function strayJoiner(s: string, j: number): boolean {
  const c = s[j];
  return (
    (c === ZWJ || c === ZWNJ) &&
    s[j - 1] !== HASANTA &&
    s[j + 1] !== HASANTA &&
    (isInBnBlock(s[j - 1]) || isInBnBlock(s[j + 1]))
  );
}

/**
 * For every place, the previous character, looking through characters that normalisation removes. In
 * one pass, so that a long run of hidden characters does not take minutes.
 */
function previous(s: string): (string | undefined)[] {
  const out: (string | undefined)[] = [];
  let last: string | undefined;
  for (let i = 0; i < s.length; i++) {
    out.push(last);
    const c = s[i] as string;
    if (!skippable(c) && !strayJoiner(s, i)) last = c;
  }
  return out;
}

const hasBase = (c: string | undefined): boolean => isConsonant(c) || c === NUKTA;

const invisibles: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    const base = { index: i, length: 1 };
    if (INVISIBLE_CHARS.has(c)) {
      out.push({
        ...base,
        code: "INVISIBLE_CHAR",
        severity: "warning",
        message: `Invisible character U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")} breaks search and matching.`,
        fix: "",
      });
    } else if (BIDI_CHARS.has(c)) {
      out.push({
        ...base,
        code: "BIDI_CONTROL",
        severity: "warning",
        message: "Hidden text-direction control character.",
        fix: "",
      });
    } else if (NBSP_CHARS.has(c)) {
      out.push({
        ...base,
        code: "NBSP",
        severity: "info",
        message: "Non-breaking space; a normal space is safer for matching.",
        fix: " ",
      });
    }
  }
  return out;
};

const joiners: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length; i++) {
    if (!strayJoiner(s, i)) continue;
    out.push({
      code: "MISPLACED_JOINER",
      severity: "warning",
      index: i,
      length: 1,
      message: "Zero-width joiner is only meaningful next to a hasanta (্).",
      fix: "",
    });
  }
  return out;
};

const visualOrder: Rule = (s) => {
  const out: Raw[] = [];
  const before = previous(s);
  for (let i = 0; i < s.length; i++) {
    const kar = s[i] as string;
    if (!PREBASE_KARS.has(kar)) continue;
    const prev = before[i];
    if (hasBase(prev) || isKar(prev) || !isConsonant(s[i + 1])) continue;
    let j = i + 1;
    const letter = () => {
      j++;
      if (s[j] === NUKTA) j++;
    };
    letter();
    while (s[j] === HASANTA && isConsonant(s[j + 1])) {
      j++;
      letter();
    }
    const cluster = s.slice(i + 1, j);
    let end = j;
    let signed = cluster + kar;
    if (kar === "\u09C7" && s[j] === "\u09BE") {
      signed = cluster + "\u09CB";
      end = j + 1;
    } else if (kar === "\u09C7" && s[j] === "\u09D7") {
      signed = cluster + "\u09CC";
      end = j + 1;
    }
    out.push({
      code: "VISUAL_ORDER",
      severity: "warning",
      index: i,
      length: end - i,
      message:
        "Vowel sign comes before its consonant (visual order, typical of text copied from PDFs).",
      fix: signed,
    });
  }
  return out;
};

const doubleSigns: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i] as string;
    const b = s[i + 1] as string;
    const signA = isKar(a) || isModifier(a);
    if (!signA || !(isKar(b) || isModifier(b))) continue;
    if (a === b) {
      out.push({
        code: "DOUBLE_SIGN",
        severity: "error",
        index: i,
        length: 2,
        message: "The same vowel sign is written twice.",
        fix: a,
      });
    } else if (isKar(a) && isKar(b) && !(a === "\u09C7" && (b === "\u09BE" || b === "\u09D7"))) {
      out.push({
        code: "DOUBLE_SIGN",
        severity: "error",
        index: i,
        length: 2,
        message: "Two different vowel signs in a row.",
      });
    }
  }
  return out;
};

const doubleHasanta: Rule = (s) => {
  const out: Raw[] = [];
  const re = /\u09CD{2,}/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    out.push({
      code: "DOUBLE_HASANTA",
      severity: "error",
      index: m.index,
      length: m[0].length,
      message: "More than one hasanta in a row.",
      fix: HASANTA,
    });
  }
  return out;
};

const signs: Rule = (s) => {
  const out: Raw[] = [];
  const before = previous(s);
  const dangling = (i: number, what: string) =>
    out.push({
      code: "DANGLING_SIGN",
      severity: "error",
      index: i,
      length: 1,
      message: `${what} has no letter to attach to.`,
    });
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    const prev = before[i];
    if (isKar(c)) {
      if (!hasBase(prev) && !isKar(prev)) dangling(i, "Vowel sign");
    } else if (c === HASANTA) {
      if (!hasBase(prev) && prev !== ZWJ && prev !== HASANTA) dangling(i, "Hasanta");
    } else if (c === NUKTA) {
      if (!isConsonant(prev)) dangling(i, "Nukta");
      else if (prev !== "\u09A1" && prev !== "\u09A2" && prev !== YA) {
        out.push({
          code: "ORPHAN_NUKTA",
          severity: "error",
          index: i,
          length: 1,
          message: "Nukta (়) only forms ড় ঢ় য় here; after this letter it is a mistake.",
        });
      }
    } else if (isModifier(c)) {
      if (!hasBase(prev) && !isKar(prev) && !isIndepVowel(prev)) dangling(i, "ঁ ং ঃ sign");
    }
  }
  return out;
};

const mixedNukta: Rule = (s) => {
  const out: Raw[] = [];
  if (!/[\u09A1\u09A2\u09AF]\u09BC/.test(s)) return out;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if (c === "\u09DC" || c === "\u09DD" || c === "\u09DF") {
      out.push({
        code: "MIXED_NUKTA",
        severity: "warning",
        index: i,
        length: 1,
        message: "Precomposed ড় ঢ় য় mixed with the decomposed form in the same text.",
        fix: c.normalize("NFC"),
      });
    }
  }
  return out;
};

const khandaTa: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    if (s[i] !== TA || s[i + 1] !== HASANTA) continue;
    if (s[i + 2] === ZWJ) {
      out.push({
        code: "LEGACY_KHANDA_TA",
        severity: "warning",
        index: i,
        length: 3,
        message: "Old way of writing ৎ (ত + hasanta + ZWJ).",
        fix: KHANDA_TA,
      });
    } else if (!isBnWordChar(s[i + 2]) && s[i + 2] !== ZWJ && s[i + 2] !== ZWNJ) {
      out.push({
        code: "FINAL_TA_HASANTA",
        severity: "info",
        index: i,
        length: 2,
        message: "Word ends in ত্; this may mean ৎ (for example হঠাৎ). Not changed by default.",
        fix: KHANDA_TA,
      });
    }
  }
  return out;
};

const rephOnYa: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length - 2; i++) {
    if (s[i] !== RA || s[i + 1] !== HASANTA || s[i + 2] !== YA) continue;
    if (isBnWordChar(s[i - 1]) || s[i - 1] === ZWJ || s[i - 1] === ZWNJ) continue;
    out.push({
      code: "REPH_ON_YA",
      severity: "warning",
      index: i,
      length: 3,
      message:
        "A word cannot start with a reph; র + ্য here means র‍্য (ra with ya-phala), as in র‍্যাব.",
      fix: RA + ZWJ + HASANTA + YA,
    });
  }
  return out;
};

const confusables: Rule = (s) => {
  const out: Raw[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    const one = { code: "CONFUSABLE" as const, severity: "warning" as const, index: i, length: 1 };
    if (c === "\u09F7") {
      out.push({
        ...one,
        message: "৷ (U+09F7) looks like the dari but is a different character.",
        fix: "।",
      });
    } else if (c === "|") {
      let j = i - 1;
      while (j >= 0 && (s[j] === " " || s[j] === "\t")) j--;
      let k = i + 1;
      while (s[k] === " " || s[k] === "\t") k++;
      // Only at the end of a line: a pipe inside a line of Bangla is often a table separator.
      if (isInBnBlock(s[j]) && (k >= s.length || s[k] === "\n" || s[k] === "\r")) {
        out.push({
          ...one,
          message: "A pipe after Bangla text is probably meant as the dari (।).",
          fix: "।",
        });
      }
    } else if ((c === "o" || c === "O") && isBnDigit(s[i - 1]) && isBnDigit(s[i + 1])) {
      out.push({
        ...one,
        message: "Latin letter o between Bangla digits; probably the digit ০.",
        fix: "০",
      });
    } else if (c === "\u09F0" || c === "\u09F1") {
      if (isBnWordChar(s[i - 1]) || isBnWordChar(s[i + 1])) {
        out.push({
          ...one,
          severity: "info",
          message: "Assamese letter ৰ or ৱ inside Bangla text; check it is intended.",
        });
      }
    }
  }
  return out;
};

const mixedDigits: Rule = (s) => {
  const out: Raw[] = [];
  const re = /[0-9\u09E6-\u09EF][0-9\u09E6-\u09EF.,]*/g;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (/[0-9]/.test(m[0]) && /[\u09E6-\u09EF]/.test(m[0])) {
      out.push({
        code: "MIXED_DIGITS",
        severity: "warning",
        index: m.index,
        length: m[0].length,
        message: "Bangla and English digits mixed in one number.",
      });
    }
  }
  return out;
};

// Earlier rules win when two issues cover the same characters.
const RULES: Rule[] = [
  invisibles,
  joiners,
  visualOrder,
  doubleSigns,
  doubleHasanta,
  signs,
  mixedNukta,
  khandaTa,
  rephOnYa,
  confusables,
  mixedDigits,
];

function collect(s: string): BanglaIssue[] {
  const accepted: BanglaIssue[] = [];
  const taken = new Uint8Array(s.length);
  for (const rule of RULES) {
    for (const raw of rule(s)) {
      const end = raw.index + raw.length;
      if (taken.subarray(raw.index, end).includes(1)) continue;
      taken.fill(1, raw.index, end);
      accepted.push({ ...raw, text: s.slice(raw.index, end) });
    }
  }
  if (s !== s.normalize("NFC")) {
    accepted.push({
      code: "NOT_NFC",
      severity: "info",
      index: 0,
      length: 0,
      text: "",
      message: "Text is not in Unicode NFC form (for example ে+া instead of ো).",
    });
  }
  return accepted.sort((a, b) => a.index - b.index || a.length - b.length);
}

/**
 * Find hidden problems in Bangla text that break search, sorting and rendering: invisible
 * characters, misplaced joiners, vowel signs in the wrong order (copied from PDFs), mixed
 * nukta forms, old khanda-ta, mixed digits and look-alike characters. Every issue has its
 * position in the original text, and a fix when a safe one exists.
 */
export function checkBangla(input: string): BanglaReport {
  if (typeof input !== "string") throw new TypeError("checkBangla expects a string");
  const issues = collect(input);
  return {
    ok: !issues.some((i) => i.severity !== "info"),
    issues,
    stats: {
      graphemes: graphemeLength(input),
      banglaLetters: [...input].filter((c) => isConsonant(c) || isIndepVowel(c)).length,
      latinLetters: (input.match(/[A-Za-z]/g) ?? []).length,
      bnDigits: (input.match(/[\u09E6-\u09EF]/g) ?? []).length,
      enDigits: (input.match(/[0-9]/g) ?? []).length,
    },
  };
}

const PRECOMPOSED_NUKTA: Record<string, string> = {
  "\u09A1\u09BC": "\u09DC",
  "\u09A2\u09BC": "\u09DD",
  "\u09AF\u09BC": "\u09DF",
};

/**
 * Repair what checkBangla can fix safely: remove invisible characters, put vowel signs after their
 * consonant, fix doubled signs and hasanta, write ৎ properly, turn a pipe into the dari, and
 * apply Unicode NFC. Running it twice gives the same result as running it once.
 *
 * @example normalizeBangla("র্যাব\u200B বাড়ি") // "র‍্যাব বাড়ি"
 */
export function normalizeBangla(input: string, opts: NormalizeBanglaOptions = {}): string {
  if (typeof input !== "string") throw new TypeError("normalizeBangla expects a string");
  const khanda = opts.khandaTa ?? "fix-legacy";
  if (khanda !== "fix-legacy" && khanda !== "fix-all") {
    throw new RangeError(`Unknown khandaTa option "${String(khanda)}"`);
  }
  const nukta = opts.nukta ?? "nfc";
  if (nukta !== "nfc" && nukta !== "precomposed") {
    throw new RangeError(`Unknown nukta option "${String(nukta)}"`);
  }
  let s = input;
  for (let round = 0; round < 6; round++) {
    const before = s;
    for (let pass = 0; pass < 10; pass++) {
      const fixes = collect(s).filter(
        (i) =>
          i.fix !== undefined &&
          (i.code !== "VISUAL_ORDER" || opts.visualOrder !== false) &&
          (i.code !== "FINAL_TA_HASANTA" || khanda === "fix-all"),
      );
      if (fixes.length === 0) break;
      // They stand in order and do not overlap.
      let next = "";
      let at = 0;
      for (const f of fixes) {
        next += s.slice(at, f.index) + (f.fix as string);
        at = f.index + f.length;
      }
      s = next + s.slice(at);
    }
    s = s.normalize("NFC");
    if (s === before) break;
  }
  if (nukta === "precomposed") {
    s = s.replace(/[\u09A1\u09A2\u09AF]\u09BC/g, (m) => PRECOMPOSED_NUKTA[m] as string);
  }
  if (opts.digits === "bn") s = s.replace(/[0-9]/g, (d) => String.fromCharCode(0x09e6 + Number(d)));
  else if (opts.digits === "en")
    s = s.replace(/[\u09E6-\u09EF]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  else if (opts.digits !== undefined)
    throw new RangeError(`Unknown digits option "${String(opts.digits)}"`);
  return s;
}
