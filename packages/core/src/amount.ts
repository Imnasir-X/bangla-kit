import { toEnglishDigits } from "./digits.js";
import { toWords } from "./words.js";
import { fromWords, type FromWordsResult } from "./fromwords.js";

const UNITS: Record<string, bigint> = {
  শত: 100n,
  শো: 100n,
  hundred: 100n,
  হাজার: 1_000n,
  thousand: 1_000n,
  k: 1_000n,
  লক্ষ: 100_000n,
  লাখ: 100_000n,
  lakh: 100_000n,
  lakhs: 100_000n,
  lac: 100_000n,
  lacs: 100_000n,
  million: 1_000_000n,
  মিলিয়ন: 1_000_000n,
  কোটি: 10_000_000n,
  crore: 10_000_000n,
  crores: 10_000_000n,
  cr: 10_000_000n,
  billion: 1_000_000_000n,
  বিলিয়ন: 1_000_000_000n,
};

const CURRENCY = new Set(["৳", "tk", "tk.", "taka", "bdt", "টাকা", "টাকার", "মাত্র", "only", "/-"]);

/** An exact decimal as integer digits and a power-of-ten scale. */
type Dec = { n: bigint; s: number };

function toDec(text: string): Dec {
  const [i, f = ""] = text.split(".");
  return { n: BigInt((i as string) + f), s: f.length };
}

function add(a: Dec, b: Dec): Dec {
  const s = Math.max(a.s, b.s);
  return { n: a.n * 10n ** BigInt(s - a.s) + b.n * 10n ** BigInt(s - b.s), s };
}

function decToString({ n, s }: Dec): string {
  const neg = n < 0n;
  const digits = (neg ? -n : n).toString().padStart(s + 1, "0");
  let out = s ? `${digits.slice(0, -s)}.${digits.slice(-s)}` : digits;
  if (s) out = out.replace(/0+$/, "").replace(/\.$/, "");
  return (neg ? "-" : "") + out;
}

/**
 * Read an amount the way people write it, mixing digits, Bangla or English unit words and
 * currency marks: "১২ লাখ ৫০ হাজার", "1.5 crore", "৳ ২.৫ কোটি টাকা", "Tk 5 lakh",
 * "12,50,000/-", "৫০k". Text with no digits is read as Bangla number words with fromWords.
 * Throws a SyntaxError on anything it cannot read exactly.
 *
 * @example parseAmount("১ কোটি ২০ লাখ").value // "12000000"
 * @example parseAmount("1.5 crore").number // 15000000
 */
export function parseAmount(text: string): FromWordsResult {
  if (typeof text !== "string") throw new TypeError("parseAmount expects a string");
  const norm = toEnglishDigits(text.normalize("NFC"))
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/৳/g, " ৳ ")
    .replace(/\/-/g, " /- ")
    .replace(/(\d)(?=[^\d\s.,/-])/g, "$1 ")
    .trim();
  if (!/[\da-z]/.test(norm)) {
    const { value, number } = fromWords(text);
    return { value: value.replace(/\.00$/, ""), number }; // whole taka, as with digits
  }
  const tokens = norm.split(/[\s,]+/).filter((t) => t && !CURRENCY.has(t));
  let negative = false;
  if (tokens[0] === "-" || tokens[0] === "minus" || tokens[0] === "মাইনাস") {
    negative = true;
    tokens.shift();
  } else if (tokens[0]?.startsWith("-")) {
    negative = true;
    tokens[0] = tokens[0].slice(1);
  }
  let total: Dec = { n: 0n, s: 0 };
  let lastGroupUnit = Infinity;
  let k = 0;
  while (k < tokens.length) {
    const t = tokens[k] as string;
    let value: Dec;
    if (/^\d+(\.\d+)?$/.test(t)) value = toDec(t);
    else if (t in UNITS) value = { n: 1n, s: 0 };
    else {
      // A single Bangla number word mixed with digits: "১২ লাখ পঞ্চাশ হাজার".
      try {
        // সাড়ে ৩ হাজার is read as সাড়ে তিন হাজার.
        const next = tokens[k + 1] ?? "";
        const small = /^\d{1,2}$/.test(next) ? toWords(next) : "";
        value = toDec(fromWords(small ? `${t} ${small}` : t).value);
        if (small) k += 1;
      } catch {
        throw new SyntaxError(`Cannot read "${t}" in "${text}"`);
      }
    }
    if (!(t in UNITS)) k += 1;
    let unit = 1n;
    while (k < tokens.length && (tokens[k] as string) in UNITS) {
      unit *= UNITS[tokens[k] as string] as bigint;
      k += 1;
    }
    if (Number(unit) >= lastGroupUnit) {
      throw new SyntaxError(`Units are out of order in "${text}"`);
    }
    lastGroupUnit = Number(unit);
    total = add(total, { n: value.n * unit, s: value.s });
  }
  if (negative) total = { n: -total.n, s: total.s };
  const value = decToString(total);
  const asNumber = Number(value);
  return { value, number: String(asNumber) === value ? asNumber : undefined };
}
