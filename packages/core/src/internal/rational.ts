import { parseNumeric, type NumericInput } from "../parse.js";

/** An exact fraction n/d with d > 0, always in lowest terms. Used so money and unit maths never round early. */
export interface Q {
  n: bigint;
  d: bigint;
}

const abs = (x: bigint): bigint => (x < 0n ? -x : x);

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export function make(n: bigint, d: bigint): Q {
  if (d === 0n) throw new RangeError("Division by zero");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

/** From a number, bigint or numeric string (ASCII or Bangla digits, commas allowed). */
export function q(input: NumericInput): Q {
  const { negative, integer, fraction } = parseNumeric(input);
  const n = BigInt(integer.toString() + fraction);
  return make(negative ? -n : n, 10n ** BigInt(fraction.length));
}

/** From "720", "435.6" or "100000000/9290304". */
export function qParse(text: string): Q {
  const [top, bottom, ...extra] = text.split("/");
  if (extra.length > 0) throw new TypeError(`Not a valid fraction: "${text}"`);
  const a = q(top as string);
  if (bottom === undefined) return a;
  const b = q(bottom);
  return make(a.n * b.d, a.d * b.n);
}

export const add = (a: Q, b: Q): Q => make(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q): Q => make(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q): Q => make(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q): Q => make(a.n * b.d, a.d * b.n);
export const cmp = (a: Q, b: Q): number => {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
};
export const isZero = (a: Q): boolean => a.n === 0n;

/** Round down to a whole number (towards negative infinity). */
export function floor(a: Q): bigint {
  const r = a.n / a.d;
  return a.n < 0n && a.n % a.d !== 0n ? r - 1n : r;
}

/**
 * Write as a decimal string with `fd` decimals, rounding half away from zero.
 * With `trim`, trailing zeros are dropped ("1.50" becomes "1.5"). "-0" is never produced.
 */
export function toDecimal(a: Q, fd: number, trim = true): string {
  const scale = 10n ** BigInt(fd);
  const scaled = (abs(a.n) * scale * 2n + a.d) / (a.d * 2n);
  const digits = scaled.toString().padStart(fd + 1, "0");
  let out = fd === 0 ? digits : `${digits.slice(0, -fd)}.${digits.slice(-fd)}`;
  if (trim && fd > 0) out = out.replace(/0+$/, "").replace(/\.$/, "");
  return a.n < 0n && scaled !== 0n ? `-${out}` : out;
}

export const toNumber = (a: Q): number => Number(a.n) / Number(a.d);
