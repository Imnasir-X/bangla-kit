import { toEnglishDigits } from "./digits.js";
import { fromWords } from "./fromwords.js";
import {
  compareReactions,
  readFormula,
  readReaction,
  sameAtoms,
  type Formula,
  type Reaction,
} from "./internal/exam-chem.js";
import {
  compareMath,
  compareZeros,
  doubtful,
  letters,
  readMath,
  work,
  type Node,
} from "./internal/exam-math.js";
import { readUnit, sameKind, type Unit } from "./internal/exam-units.js";
import { EXAM_TERMS } from "./packs/exam-terms.js";
import { readDate } from "./papers.js";
import { banglaSearchKey } from "./searchkey.js";

export type ExamResult = "right" | "wrong" | "unsure";

/** Why an answer got its result, in English and Bangla. */
export const EXAM_REASONS = {
  same: ["It is the same answer.", "একই উত্তর।"],
  "same-value": ["It has the same value.", "মান একই।"],
  rounded: ["It is the same after rounding.", "আসন্ন মান নিলে একই।"],
  "same-meaning": ["The two words mean the same.", "দুটি শব্দের অর্থ একই।"],
  empty: ["Nothing was answered.", "কোনো উত্তর নেই।"],
  "other-choice": ["Another option was chosen.", "অন্য অপশন বেছে নেওয়া হয়েছে।"],
  "other-value": ["The value is different.", "মান আলাদা।"],
  "other-unit": ["The unit measures something else.", "এককটি অন্য রাশির।"],
  "other-count": ["An answer is missing, or there is one too many.", "উত্তর কম বা বেশি আছে।"],
  "other-term": ["It is the word for something else.", "এটি অন্য কিছুর নাম।"],
  "other-formula": ["The atoms or the charge are different.", "পরমাণু বা আধান আলাদা।"],
  "other-reaction": ["The reaction is different.", "বিক্রিয়াটি আলাদা।"],
  "not-balanced": ["The reaction is not balanced.", "বিক্রিয়াটির সমতা হয়নি।"],
  "other-date": ["The date is different.", "তারিখ আলাদা।"],
  close: [
    "The value is close. Check how much rounding is allowed.",
    "মান কাছাকাছি। কতটা আসন্ন মান চলবে দেখুন।",
  ],
  "unit-missing": ["Only one of the two has a unit.", "দুটির একটিতে একক নেই।"],
  "positive-only": ["It is the same only for positive values.", "শুধু ধনাত্মক মানের জন্য একই।"],
  "constant-missing": [
    "Only one of the two has the constant of integration.",
    "দুটির একটিতে যোগজ ধ্রুবক নেই।",
  ],
  "other-letters": ["It uses other letters than the key.", "উত্তরে অন্য প্রতীক ব্যবহার হয়েছে।"],
  "name-and-formula": ["One is a name and the other a formula.", "একটি নাম, অন্যটি সংকেত।"],
  "same-atoms": [
    "The same atoms are written differently. It may be an isomer.",
    "পরমাণু একই, লেখা আলাদা। সমাণু হতে পারে।",
  ],
  "letter-case": ["Capital and small letters are different.", "বড় ও ছোট হাতের অক্ষর আলাদা।"],
  "other-base": [
    "The value is the same, but the number base is not.",
    "মান একই, কিন্তু সংখ্যার ভিত্তি আলাদা।",
  ],
  spelling: ["Only the spelling seems different.", "শুধু বানান আলাদা মনে হচ্ছে।"],
  "key-problem": ["Check the answer key first.", "আগে উত্তরমালাটি দেখুন।"],
  "not-read": ["It could not be read for sure.", "নিশ্চিতভাবে পড়া যায়নি।"],
  words: ["Words must be judged by a person.", "লেখা উত্তর একজন মানুষকে দেখতে হবে।"],
} as const satisfies Record<string, readonly [en: string, bn: string]>;

export type ExamReason = keyof typeof EXAM_REASONS;

export interface ExamCheck {
  /** "wrong" only when both answers were understood. Whatever is not certain is "unsure". */
  result: ExamResult;
  why: ExamReason;
  note: string;
  noteBn: string;
}

export interface ExamOptions {
  /** How far a number may be off and still be right, as a share: 0.01 is 1%. Default: only rounding. */
  tolerance?: number;
}

type Verdict = readonly [ExamResult, ExamReason];
const RIGHT: Verdict = ["right", "same"];
const EQUAL: Verdict = ["right", "same-value"];
const NOT_READ: Verdict = ["unsure", "not-read"];
const OTHER: Verdict = ["wrong", "other-value"];

const LONGEST = 2000;
/** More numbers or parts than a short answer has. Every pair is compared, so a long list would be slow. */
const MANY = 40;
const UP: Record<string, string> = Object.fromEntries(
  [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ"].map((c, i) => [c, "0123456789+-n"[i] as string]),
);
const DOWN: Record<string, string> = Object.fromEntries(
  [..."₀₁₂₃₄₅₆₇₈₉"].map((c, i) => [c, String(i)]),
);

/** One way of writing signs and digits, whatever keyboard, book or LaTeX it came from. */
function tidy(input: string): string {
  let s = toEnglishDigits(input.normalize("NFC"))
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/(\d)\s*\/[-=](?:\s*(?:টাকা|tk|taka))?(?=\s|$)/gi, "$1 taka") // 1,500/-
    // People type ঃ for a colon.
    .replace(/(\d|উত্তর|^\s*[কখগঘঙ])\s*ঃ/g, "$1:")
    .replace(/[$]|\\(?:left|right|,|;|!|mathrm|text)(?![a-z])/g, "")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/\\pi/g, "π")
    .replace(/\\pm/g, "±")
    .replace(/\\(?:rightarrow|to)(?![a-z])/g, "→")
    .replace(/\\leq?(?![a-z])/g, "≤")
    .replace(/\\geq?(?![a-z])/g, "≥")
    .replace(/\\circ/g, "°")
    .replace(/\^\{?°\}?/g, "°");
  for (let i = 0; i < 4; i++)
    s = s
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))")
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)");
  return (
    s
      .replace(/\\([a-z]+)/g, "$1")
      .replace(/([_^])\{([^{}]*)\}/g, (_, sign: string, x: string) =>
        sign === "^" ? `^(${x})` : `_${x} `,
      )
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ]+/g, (m) => `^(${[...m].map((c) => UP[c]).join("")})`)
      .replace(/[₀-₉]+/g, (m) => `_${[...m].map((c) => DOWN[c]).join("")} `)
      .replace(/½/g, " 1/2")
      .replace(/¼/g, " 1/4")
      .replace(/¾/g, " 3/4")
      .replace(/[×⋅·∙•✕]/g, "*")
      .replace(/÷/g, "/")
      .replace(/[−–—‒]/g, "-")
      .replace(/[µ]/g, "μ")
      .replace(/<=(?!>)/g, "≤")
      .replace(/>=/g, "≥")
      .replace(/\+\/-|\+-/g, "±")
      .replace(/([îĵ])|([k])\u0302/g, (_, a: string | undefined) =>
        a ? (a === "î" ? "i" : "j") : "k",
      )
      .replace(/(\d)\s*[xX]\s*(?=10\s*\^)/g, "$1*")
      // 1,25,000 and 1,234 are numbers, and 2, 3 is a list
      .replace(/(?<![\d,.])\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,])/g, (m) => m.replace(/,/g, ""))
      .replace(
        /^\s*(?:∴|অতএব,?|সুতরাং,?|(?:সঠিক\s+)?উত্তর\s*[:=-]?|ans(?:wer)?\b\s*[.:=-]?)\s*/i,
        "",
      )
      .replace(/\s*(?:হবে|হয়)?\s*[।.]?\s*$/, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

// ---- options: ক, (খ), "গ) ৫ মিটার", B.

const OPTIONS = "কখগঘঙ";
function readChoice(s: string): { letter: number; rest: string; bangla: boolean } | undefined {
  const m =
    /^\(\s*([কখগঘঙa-eA-E])\s*\)\s*(.*)$/.exec(s) ??
    /^([কখগঘঙa-eA-E])\s*[).:।]\s*(.*)$/.exec(s) ??
    /^([কখগঘঙ])()$/.exec(s) ??
    /^([a-eA-E])()$/.exec(s);
  if (!m) return undefined;
  const c = m[1] as string;
  const bangla = OPTIONS.includes(c);
  return {
    letter: bangla ? OPTIONS.indexOf(c) : c.toLowerCase().charCodeAt(0) - 97,
    rest: m[2] as string,
    bangla,
  };
}

/** i ও ii, as in questions with three statements. */
function readStatements(s: string): string | undefined {
  const parts = s
    .toLowerCase()
    .split(/\s*(?:,|ও|এবং|and|&)\s*/)
    .filter(Boolean);
  if (!parts.every((p) => /^(?:i{1,3}|iv|v)$/.test(p)) || (parts.length === 1 && s === "i"))
    return undefined;
  return [...new Set(parts)].sort().join(" ");
}

// ---- numbers with units

interface Value {
  value: number;
  unit?: Unit;
  /** Half of the last digit that was written, for numbers with a decimal point. */
  half?: number;
  base?: string;
  /** সাল after a year, or জন after a number of people. */
  counts?: "count" | "year";
}

const PARTS: Record<string, number> = Object.fromEntries(
  "অর্ধেক:.5 অর্ধাংশ:.5 তৃতীয়াংশ:3 চতুর্থাংশ:4 পঞ্চমাংশ:5 ষষ্ঠাংশ:6 সপ্তমাংশ:7 অষ্টমাংশ:8 নবমাংশ:9 দশমাংশ:10 শতাংশ:100"
    .normalize("NFC")
    .split(" ")
    .map((x) => [x.split(":")[0] as string, Number(x.split(":")[1])]),
);
/** তেত্রিশ দশমিক তিন, এক তৃতীয়াংশ, অর্ধেক. */
function wordValue(s: string): number | undefined {
  if (!/^[\u0980-\u09E3\s-]+$/.test(s)) return undefined;
  const words = s.split(/[\s-]+/);
  const part = PARTS[words.at(-1) as string];
  if (part !== undefined && part < 1) return words.length === 1 ? part : undefined;
  try {
    const n = fromWords((part ? words.slice(0, -1) : words).join(" ")).number;
    return n === undefined ? undefined : n / (part ?? 1);
  } catch {
    return undefined;
  }
}

function readValue(s: string): Value | undefined {
  const money = /^(?:৳|tk\.?|BDT)\s*(.+)$/i.exec(s);
  if (money && /\d$/.test(money[1] as string)) return readValue(`${money[1] as string} taka`);
  const base =
    /^\(?([0-9A-Fa-f]+(?:\.[0-9A-Fa-f]+)?)\)?_(2|8|10|16)$/.exec(s) ??
    /^\(([0-9A-Fa-f]+(?:\.[0-9A-Fa-f]+)?)\)(2|8|10|16)$/.exec(s);
  if (base) {
    const n = Number(base[2]);
    const [whole, rest = ""] = (base[1] as string).toLowerCase().split(".") as [string, string?];
    const digits = [...whole, ...rest].map((c) => parseInt(c, 16));
    if (digits.some((d) => d >= n)) return undefined;
    return {
      value: digits.reduce((sum, d) => sum * n + d, 0) / n ** rest.length,
      base: base[2] as string,
    };
  }
  const word = wordValue(s);
  if (word !== undefined) return { value: word };

  // The shortest number at the start with a unit behind it.
  for (const m of s.matchAll(/(?<=[\d)π!])(?=[^\d.]|$)|(?<=[\u0980-\u09E3])(?=\s)/g)) {
    const [front, back] = [s.slice(0, m.index).trim(), s.slice(m.index).trim()];
    const unit = back === "" ? undefined : readUnit(back);
    if (back !== "" && unit === undefined) continue;
    // In sin 30° the degrees belong to the 30.
    if (back.startsWith("°") && /[a-z]/i.test(front)) continue;
    const node = readMath(degrees(front));
    const value = node && letters(node).size === 0 ? work(node) : undefined;
    const n: number = value
      ? Math.abs(value[1]) <= 1e-12 * Math.abs(value[0])
        ? value[0]
        : NaN
      : (wordValue(front) ?? NaN);
    if (!Number.isFinite(n)) continue;
    const shown = /^-?(\d*)\.(\d+)(?:\s*\*\s*10\s*\^\s*\(?(-?\d+)\)?)?$/.exec(front);
    const enough =
      shown && `${shown[1] as string}${shown[2] as string}`.replace(/^0+/, "").length >= 2;
    return {
      value: n,
      ...(typeof unit === "string" ? { counts: unit } : unit && { unit }),
      ...(enough && { half: 0.5 * 10 ** (Number(shown[3] ?? 0) - (shown[2] as string).length) }),
    };
  }
  return undefined;
}
/** sin 30° works in radians inside. */
const degrees = (s: string): string => s.replace(/(\d+(?:\.\d+)?)\s*°(?![CF])/g, "($1*π/180)");

function compareValues(key: Value, got: Value, tolerance: number): Verdict {
  const judge = (a: number, b: number, half?: number): Verdict => {
    const gap = Math.abs(a - b);
    const most = Math.max(Math.abs(a), Math.abs(b));
    if (gap <= 1e-9 * most) return EQUAL;
    if (doubtful(Math.abs(a), Math.abs(b))) return NOT_READ;
    if (gap <= tolerance * Math.abs(a)) return ["right", "rounded"];
    if (half !== undefined && gap <= half * (1 + 1e-9)) return ["right", "rounded"];
    return gap <= 0.011 * most ? ["unsure", "close"] : OTHER;
  };
  if (key.counts && got.counts && key.counts !== got.counts) return NOT_READ;
  if (key.base !== got.base) {
    const v = judge(key.value, got.value);
    return v[0] === "right" ? ["unsure", "other-base"] : v;
  }
  const [a, b] = [key.unit, got.unit];
  if (a && b) {
    if (!sameKind(a, b)) return ["wrong", "other-unit"];
    const scale = b.factor / a.factor;
    return judge(key.value, got.value * scale + (b.plus - a.plus) / a.factor, key.half);
  }
  if (!a && !b) return judge(key.value, got.value, key.half);
  // 50% is 1/2, and 30° is π/6. Any other unit says something that the bare number does not.
  const unit = (a ?? b) as Unit;
  if (unit.size.every((n) => n === 0)) {
    const v = a
      ? judge(key.value, got.value / a.factor, key.half)
      : judge(key.value, got.value * unit.factor, key.half);
    if (v[0] !== "wrong") return v;
  }
  return judge(key.value, got.value, key.half)[0] === "wrong" ? OTHER : ["unsure", "unit-missing"];
}

// ---- expressions, equations and lists of them

/** x2 may be x² or x₂, so it is never the reason for "wrong". */
const vague = (s: string): boolean => /[A-Za-z]\d/.test(s);
/** cat is a word, and not c times a times t. */
const wordy = (s: string): boolean =>
  /[A-Za-z]{4,}/.test(s.replace(/arc|co?sec|sin|cos|tan|cot|sec|log|ln|exp|sqrt/g, " ")) ||
  /^[A-Za-z]{3,}$/.test(s);
const math = (s: string, other = false): Node | undefined =>
  wordy(s) ? undefined : readMath(degrees(s), other);

const CONSTANT = /\s*\+\s*(?:c|C|k|K|ধ্রুবক|const\.?|constant)(?:_\d+ ?)?$/;
function compareExpressions(key: string, got: string): Verdict {
  const cut = [key, got].map((s) => s.replace(CONSTANT, "")) as [string, string];
  // compare() has already seen that both can be read.
  const [a, b] = [math(cut[0]) as Node, math(cut[1]) as Node];
  const has = [cut[0] !== key, cut[1] !== got];
  const [inA, inB] = [letters(a), letters(b)];
  if (inA.size === 0 && inB.size === 0 && !has[0] && !has[1])
    return { same: EQUAL, unclear: NOT_READ }[compareMath(a, b) as string] ?? OTHER;
  const match = compareMath(a, b);
  if (match === "same" || (match === "constant" && has[0] && has[1]))
    return has[0] === has[1] ? EQUAL : ["unsure", "constant-missing"];
  if (match === "positive") return ["unsure", "positive-only"];
  if (match === "unclear" || vague(key) || vague(got)) return NOT_READ;
  // a/bc can mean two things, so it is only wrong when it is wrong in both.
  const [c, d] = [math(cut[0], true) as Node, math(cut[1], true) as Node];
  if (compareMath(c, b) === "same" || compareMath(a, d) === "same") return NOT_READ;
  if (inA.size !== inB.size || [...inA].some((x) => !inB.has(x)))
    return ["unsure", "other-letters"];
  return OTHER;
}

interface Statement {
  /** The letter in front, as in x = 5. */
  name?: string;
  /** What it is, or the whole equation. */
  body: string;
  equation?: readonly [string, string];
}
/** x, x_1, F_net, f(x), y', dy/dx */
const NAME = /^(?:[A-Za-zα-ωΑ-Ω](?:_?\w+ ?)?|[A-Za-z]'*\([a-z]\)|[A-Za-z]'+|d[a-z]\/d[a-z])$/;
function readStatement(s: string): Statement {
  const sides = s.split("=").map((x) => x.trim());
  if (sides.length === 1 || sides.includes("")) return { body: s };
  const [first, last] = [sides[0] as string, sides.at(-1) as string];
  if (NAME.test(first) || /^[\u0980-\u09E3 ]+$/.test(first) || sides.length > 2)
    return {
      name: first,
      body: last,
      ...(sides.length === 2 && { equation: [first, last] as const }),
    };
  return { body: s, equation: [first, last] };
}

function compareStatements(key: string, got: string, tolerance: number): Verdict {
  const [a, b] = [readStatement(key), readStatement(got)];
  if (a.equation && b.equation && !(a.name && b.name && a.name === b.name)) {
    const [f, g] = [a.equation, b.equation].map(([l, r]) => math(`(${l})-(${r})`) as Node) as [
      Node,
      Node,
    ];
    const own = letters(f);
    const other = letters(g);
    if (own.size !== other.size || [...own].some((x) => !other.has(x)))
      return ["unsure", "other-letters"];
    const match = compareZeros(f, g);
    return match === "same" ? EQUAL : match === "different" && !vague(key + got) ? OTHER : NOT_READ;
  }
  if ((a.equation && !a.name) || (b.equation && !b.name)) return NOT_READ;
  const [x, y] = [readValue(a.body), readValue(b.body)];
  if (x && y) return compareValues(x, y, tolerance);
  return compareExpressions(a.body, b.body);
}

interface List {
  parts: string[];
  /** (2, 3) and [2, 3) have an order. */
  ordered: boolean;
  brackets: string;
}
function readList(input: string): List {
  let s = input;
  let brackets = "";
  let ordered = false;
  const closed = /^([[({\]])(.*)([\])}[])$/.exec(s);
  if (closed && /[,;]/.test(closed[2] as string) && !/[()[\]{}]/.test(closed[2] as string)) {
    s = closed[2] as string;
    ordered = closed[1] !== "{";
    if (ordered)
      brackets = `${closed[1] as string}${closed[3] as string}`
        .replace(/^\]/, "(")
        .replace(/\[$/, ")");
  }
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  const split = /[()]|[,;]|\s(?:or|and|বা|অথবা|এবং|ও)\s/g;
  for (let m = split.exec(s); m; m = split.exec(s)) {
    if (m[0] === "(") depth++;
    else if (m[0] === ")") depth--;
    else if (depth === 0) {
      parts.push(s.slice(from, m.index));
      from = m.index + m[0].length;
    }
  }
  parts.push(s.slice(from));
  const name = /^\s*([A-Za-zα-ωθ])\s*=/.exec(parts[0] as string)?.[1];
  const all = parts
    .map((p) => p.trim())
    .filter(Boolean)
    // x = 2, 3 is x = 2 and x = 3
    .map((p) => (name && !p.includes("=") ? `${name} = ${p}` : p))
    .flatMap((p) => (p.split("±").length === 2 ? [p.replace("±", "+"), p.replace("±", "-")] : [p]))
    .map((p) => p.replace(/(^|=)\s*\+/, "$1 ").trim());
  return { parts: all, ordered, brackets };
}

const names = (l: List): string[] => l.parts.map((p) => readStatement(p).name ?? "");
function compareLists(key: List, got: List, tolerance: number): Verdict {
  if (key.brackets !== got.brackets && key.ordered && got.ordered) return OTHER;
  // The point (2, 3) and x = 2, y = 3
  for (const [a, b] of [
    [key, got],
    [got, key],
  ] as const) {
    const own = names(b).sort();
    if (
      a.brackets === "()" &&
      !b.ordered &&
      ["x y", "x y z"].includes(own.join(" ")) &&
      own.length === a.parts.length
    )
      a.parts = a.parts.map((p, i) => `${own[i] as string} = ${p}`);
  }
  if (key.parts.length !== got.parts.length) return ["wrong", "other-count"];
  if (key.ordered !== got.ordered && !key.parts[0]?.includes("=")) return NOT_READ;
  const worst = (list: Verdict[]): Verdict =>
    list.find((v) => v[0] === "wrong") ??
    list.find((v) => v[0] === "unsure") ??
    list.find((v) => v[1] === "rounded") ??
    EQUAL;
  if (key.ordered && got.ordered && !key.parts[0]?.includes("="))
    return worst(key.parts.map((p, i) => compareStatements(p, got.parts[i] as string, tolerance)));
  const left = [...got.parts];
  return worst(
    key.parts.map((p) => {
      const own = readStatement(p).name;
      const same = left.filter(
        (x) => !own || !readStatement(x).name || readStatement(x).name === own,
      );
      const all = (same.length > 0 ? same : left).map(
        (x) => [x, compareStatements(p, x, tolerance)] as const,
      );
      const best =
        all.find(([, v]) => v[0] === "right") ??
        all.find(([, v]) => v[0] === "unsure") ??
        (all[0] as (typeof all)[number]);
      if (best[1][0] !== "wrong") left.splice(left.indexOf(best[0]), 1);
      return best[1];
    }),
  );
}

// ---- x > 3, 2 < x ≤ 5, |x| < 3

type Limit = { a: Node; b: Node; sign: string };
function readLimits(s: string): Limit[] | undefined {
  const out: Limit[] = [];
  for (const part of s.split(/,|\s(?:and|এবং|ও)\s/)) {
    const bits = part.split(/([<>≤≥])/);
    if (bits.length < 3) return undefined;
    for (let i = 0; i + 2 < bits.length; i += 2) {
      const [a, b] = [math((bits[i] as string).trim()), math((bits[i + 2] as string).trim())];
      if (!a || !b) return undefined;
      out.push({ a, b, sign: bits[i + 1] as string });
    }
  }
  return out;
}
function compareLimits(key: string, got: string): Verdict {
  const [a, b] = [readLimits(key), readLimits(got)];
  if (!a || !b) return NOT_READ;
  const all = (l: Limit[]): Set<string> =>
    l.reduce((into, x) => letters(x.b, letters(x.a, into)), new Set<string>());
  const [own, other] = [all(a), all(b)];
  const name = [...own][0];
  if (own.size !== 1 || other.size !== 1 || name === undefined || !other.has(name))
    return ["unsure", "other-letters"];
  const holds = (l: Limit[], x: number): boolean =>
    l.every(({ a, b, sign }) => {
      const [l, r] = [a, b].map((n) => work(n, { [name]: [x, 0] })[0]) as [number, number];
      const gap = l - r;
      if (Math.abs(gap) <= 1e-9 * Math.max(Math.abs(l), Math.abs(r)))
        return sign === "≤" || sign === "≥";
      return (sign === "<" || sign === "≤") === gap < 0;
    });
  // The numbers in both answers are where something can change.
  const found = [...`${key} ${got}`.matchAll(/\d+(?:\.\d+)?(?:\/\d+)?/g)].map((m) => {
    const [t, u = "1"] = m[0].split("/") as [string, string?];
    return Number(t) / Number(u);
  });
  // √2 and 10^4 are not in that list, and neither is what lies between them.
  for (const side of [...a, ...b].flatMap((l) => [l.a, l.b])) {
    if (letters(side).size > 0) continue;
    const [value] = work(side);
    if (Number.isFinite(value)) found.push(value, Math.sqrt(Math.abs(value)));
  }
  const edges = [...new Set(found)];
  if (edges.length > MANY || a.length + b.length > MANY) return NOT_READ;
  const between = edges.flatMap((e) => edges.map((f) => (e + f) / 2));
  const points = [...edges, ...between].flatMap((e) =>
    [e, e * 1.0001, e * 0.9999].flatMap((x) => [x, -x]),
  );
  for (let x = -50; x <= 50; x += 0.25) points.push(x);
  const different = points.some((x) => holds(a, x) !== holds(b, x));
  if (different) return OTHER;
  const signs = (l: Limit[]): string =>
    [...new Set(l.map((x) => (/[≤≥]/.test(x.sign) ? "e" : "n")))].sort().join("");
  return signs(a) === signs(b) ? EQUAL : NOT_READ;
}

// ---- formulas and words

const sound = (s: string): string =>
  banglaSearchKey(s.toLowerCase().replace(/['’"“”().।?!,-]/g, " ")).trim();
const formulaKey = (s: string): string =>
  s.replace(/[_\s]/g, "").replace(/[*.](?=\d*[A-Z(])/g, "·");
/** A formula and not a word or a letter: it has a number in it, or two elements. */
const isFormula = (s: string): boolean =>
  readFormula(s) !== undefined &&
  (/[A-Za-z)\]]_?\d/.test(s) || (s.match(/[A-Z]/g) ?? []).length > 1 || /[+-]\)?$/.test(s));

let groups: Map<string, { group: number; formula: boolean }> | undefined;
function term(s: string): { group: number; formula: boolean } | undefined {
  if (!groups) {
    groups = new Map();
    let group = 0;
    for (const line of EXAM_TERMS.trim().split("\n")) {
      group++;
      for (const word of line.split(/ = /)) {
        const formula = isFormula(word) && !/^[A-Z]{3}$/.test(word);
        groups.set(formula ? `f:${formulaKey(word)}` : sound(word), { group, formula });
      }
    }
  }
  const word = sound(s);
  return groups.get(`f:${formulaKey(s)}`) ?? (word === "" ? undefined : groups.get(word));
}

function compareFormulas(key: string, got: string, a: Formula, b: Formula): Verdict {
  if (a.text === b.text) return RIGHT;
  if (!sameAtoms(a.atoms, b.atoms) || a.charge !== b.charge)
    return a.text.replace(/I/g, "l").toLowerCase() === b.text.replace(/I/g, "l").toLowerCase()
      ? ["unsure", "letter-case"]
      : ["wrong", "other-formula"];
  const [x, y] = [term(key), term(got)];
  return x && x.group === y?.group ? ["right", "same-meaning"] : ["unsure", "same-atoms"];
}

function checkReactions(key: Reaction, got: Reaction): Verdict {
  const match = compareReactions(key, got);
  if (match === "same") return key.balanced ? RIGHT : ["unsure", "key-problem"];
  if (!key.balanced) return ["unsure", "key-problem"];
  if (match === "times" || !got.balanced) return ["wrong", "not-balanced"];
  return ["wrong", "other-reaction"];
}

/** AaBb and TT: pairs of one letter. The order in a pair does not matter. */
function readGenotype(s: string): string | undefined {
  const text = s.replace(/\s/g, "");
  if (!/^(?:[A-Za-z]{2}){1,5}$/.test(text)) return undefined;
  const pairs = text.match(/../g) as string[];
  if (pairs.some((p) => p[0]?.toLowerCase() !== p[1]?.toLowerCase())) return undefined;
  return pairs
    .map((p) => [...p].sort().join(""))
    .sort()
    .join(" ");
}

const readBlood = (s: string): string | undefined =>
  /^(A|B|AB|O)\s*(?:Rh)?\s*\(?([+-])(?:ve)?\)?$/i.exec(s)?.slice(1).join("").toUpperCase();

const CORES: Record<string, string> = { He: "1s2" };
CORES.Ne = `${CORES.He as string} 2s2 2p6`;
CORES.Ar = `${CORES.Ne} 3s2 3p6`;
CORES.Kr = `${CORES.Ar} 4s2 3d10 4p6`;
CORES.Xe = `${CORES.Kr} 5s2 4d10 5p6`;
/** 1s² 2s² 2p⁶ 3s¹ and [Ne] 3s¹, in any order. */
function readShells(s: string): string | undefined {
  const text = s
    .replace(/^\[(He|Ne|Ar|Kr|Xe)\]/, (_, core: string) => `${CORES[core] as string} `)
    .replace(/\^\(?(\d+)\)?/g, "$1 ");
  const shells = text.match(/[1-7][spdf](?:1[0-4]|[1-9])(?=\s|[1-7][spdf]|$)/g);
  if (!shells || shells.join("") !== text.replace(/[\s,]/g, "")) return undefined;
  return shells.sort().join(" ");
}

const readRatio = (s: string): number[] | undefined =>
  /^\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)+$/.test(s) ? s.split(/:/).map(Number) : undefined;

function compare(key: string, got: string, tolerance: number): Verdict {
  if (got === "") return ["wrong", "empty"];
  if (key === "") return ["unsure", "key-problem"];
  if (key.length > LONGEST || got.length > LONGEST) return NOT_READ;
  if (key === got) return RIGHT;

  const [a, b] = [readChoice(key), readChoice(got)];
  if (a && b && (a.bangla || b.bangla || a.rest !== "" || b.rest !== "" || key.length === 1)) {
    if (a.letter === b.letter) return RIGHT;
    return a.rest !== "" && b.rest !== "" && compare(a.rest, b.rest, tolerance)[0] === "right"
      ? ["unsure", "key-problem"]
      : ["wrong", "other-choice"];
  }
  if (a && a.rest !== "" && !b) return compare(a.rest, got, tolerance);
  if (b && b.rest !== "" && !a) return compare(key, b.rest, tolerance);
  if (a?.bangla || b?.bangla) return NOT_READ;

  const [i, ii] = [readStatements(key), readStatements(got)];
  if (i && ii) return i === ii ? RIGHT : ["wrong", "other-choice"];

  for (const [read, why] of [
    [readGenotype, "other-term"],
    [readBlood, "other-term"],
    [readShells, "other-value"],
  ] as const) {
    const [one, two] = [read(key), read(got)];
    if (one && two) return one === two ? RIGHT : ["wrong", why];
  }

  const [from, to] = [readReaction(key), readReaction(got)];
  if (from && to) return checkReactions(from, to);
  if (from || to) return NOT_READ;

  const [p, q] = [readRatio(key), readRatio(got)];
  if (p && q) {
    const same =
      p.length === q.length &&
      p.every(
        (x, n) =>
          Math.abs(x * (q[0] as number) - (q[n] as number) * (p[0] as number)) <=
          1e-9 * x * (q[0] as number),
      );
    return same ? EQUAL : OTHER;
  }

  const [day, other] = [readDate(key), readDate(got)];
  if (day && other) return day === other ? EQUAL : ["wrong", "other-date"];

  if (isFormula(key) && formulaKey(key) === formulaKey(got)) return RIGHT;
  const [x, y] = [term(key), term(got)];
  if (x && x.group === y?.group)
    return x.formula === y.formula ? ["right", "same-meaning"] : ["unsure", "name-and-formula"];

  if (isFormula(key)) {
    const [a, b] = [readFormula(key), readFormula(got)];
    if (a && b) return compareFormulas(key, got, a, b);
    if (formulaKey(key).toLowerCase() === formulaKey(got).toLowerCase())
      return ["unsure", "letter-case"];
  }
  if (x && y) return ["wrong", "other-term"];
  if (/[<>≤≥]/.test(key) || /[<>≤≥]/.test(got)) return compareLimits(key, got);

  const [l, m] = [readList(key), readList(got)];
  if (Math.max(l.parts.length, m.parts.length) > MANY) return NOT_READ;
  const readable = (list: List): boolean =>
    list.parts.length > 0 &&
    list.parts.every((part) => {
      const s = readStatement(part);
      return s.equation && !s.name
        ? math(`(${s.equation[0]})-(${s.equation[1]})`) !== undefined
        : readValue(s.body) !== undefined || math(s.body.replace(CONSTANT, "")) !== undefined;
    });
  if (readable(l) && readable(m)) return compareLists(l, m, tolerance);
  if (readable(l) || readable(m)) return NOT_READ;

  // ∪ and ∩ are not letters, but they make another answer.
  const signs = (s: string): string =>
    s
      .replace(/(\p{L}\p{M}*)-(?=\p{L})/gu, "$1")
      .replace(/[\p{L}\p{M}\p{N}\s.,;:'"“”‘’()।?!_]/gu, "");
  if (signs(key) !== signs(got)) return NOT_READ;
  if (sound(key) === sound(got) && sound(key) !== "") {
    // Homo sapiens may start with a small letter. In mA and MA, a capital makes another answer.
    const capitals = (s: string): string =>
      s.replace(/[A-Za-z]{4,}/g, "").replace(/[^A-Za-z]/g, "");
    return capitals(key) === capitals(got) ? RIGHT : ["unsure", "letter-case"];
  }
  const loose = (s: string): string =>
    banglaSearchKey(sound(s), { loose: true }).replace(/\s/g, "");
  return ["unsure", loose(key) === loose(got) && loose(key) !== "" ? "spelling" : "words"];
}

/**
 * Compares a short exam answer with the answer key. It knows that ১/৩ is এক তৃতীয়াংশ, that ৫ সেমি is
 * 0.05 m, that (x+1)² is x²+2x+1, and that 2H2 + O2 → 2H2O is balanced. It looks at the final answer only.
 */
export function checkExamAnswer(key: string, answer: string, opts: ExamOptions = {}): ExamCheck {
  if (typeof key !== "string" || typeof answer !== "string")
    throw new TypeError("checkExamAnswer expects two strings");
  const tolerance = opts.tolerance ?? 0;
  if (!(tolerance >= 0 && tolerance < 1)) throw new RangeError("tolerance must be from 0 to 1");
  // Never cut them: two long answers can start in the same way.
  const [result, why] =
    Math.max(key.length, answer.length) > LONGEST * 2
      ? NOT_READ
      : compare(tidy(key), tidy(answer), tolerance);
  const [note, noteBn] = EXAM_REASONS[why];
  return { result, why, note, noteBn };
}

export interface ReactionCheck {
  balanced: boolean;
  /** Every element, with how many atoms are on each side. */
  atoms: { element: string; left: number; right: number }[];
}

/** Counts the atoms on both sides of a reaction. Gives null when it cannot read the reaction. */
export function checkReaction(text: string): ReactionCheck | null {
  if (typeof text !== "string") throw new TypeError("checkReaction expects a string");
  const r = text.length > LONGEST ? undefined : readReaction(tidy(text));
  if (!r) return null;
  const elements = [...new Set([...r.leftAtoms.keys(), ...r.rightAtoms.keys()])];
  return {
    balanced: r.balanced,
    atoms: elements.map((element) => ({
      element,
      left: r.leftAtoms.get(element) ?? 0,
      right: r.rightAtoms.get(element) ?? 0,
    })),
  };
}
