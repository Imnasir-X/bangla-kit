import { toEnglishDigits } from "./digits.js";
import { formatLakh } from "./format.js";
import {
  GOLD,
  LAND,
  WEIGHT,
  type GoldUnit,
  type KindConfig,
  type LandUnit,
  type MeasureKind,
  type UnitProfile,
  type WeightUnit,
} from "./units-data.js";
import {
  add,
  cmp,
  div,
  floor,
  isZero,
  make,
  mul,
  q,
  qParse,
  sub,
  toDecimal,
  type Q,
} from "./internal/rational.js";
import type { NumericInput } from "./parse.js";
import { toWords } from "./words.js";

export interface ConvertOptions<U extends string> {
  /** A profile name, or your own profile object. Default depends on the kind (see the profile tables). */
  profile?: string | UnitProfile<U>;
  /** Decimals in the result, 0 to 12. Default 4. Trailing zeros are dropped. */
  fractionDigits?: number;
  /** Digits in `text`. Default bn. */
  digits?: "bn" | "en";
}

export interface Quantity {
  /** Exact decimal string, e.g. "3600" or "0.9983". */
  value: string;
  number: number;
  /** Unit id, e.g. "sqft". */
  unit: string;
  unitBn: string;
  /** e.g. "৩,৬০০ বর্গফুট". */
  text: string;
  profile: string;
  /** False when the size of a unit used here has not been checked against a published source. */
  verified: boolean;
}

export interface ParsedMeasure {
  kind: MeasureKind;
  parts: { value: string; unit: string }[];
  /** The whole measure in the base unit (square feet or grams). */
  total: string;
  baseUnit: string;
}

export interface FormatMeasureOptions {
  kind: MeasureKind;
  /** Units to break the value into, e.g. ["bigha", "katha"]. */
  into: string[];
  profile?: string | UnitProfile<string>;
  digits?: "bn" | "en";
  /** Write the numbers in Bangla words, like a deed: "এক বিঘা পনেরো কাঠা". */
  words?: boolean;
  /** Decimals for the smallest unit. Default 2. */
  fractionDigits?: number;
}

type AnyConfig = KindConfig<string>;
const CONFIGS: Record<MeasureKind, AnyConfig> = {
  land: LAND as AnyConfig,
  gold: GOLD as AnyConfig,
  weight: WEIGHT as AnyConfig,
};

const norm = (s: string): string =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s.\-_]+/g, "");

const INDEX = new Map<MeasureKind, Map<string, string>>();
function index(kind: MeasureKind): Map<string, string> {
  let m = INDEX.get(kind);
  if (!m) {
    m = new Map();
    for (const [id, def] of Object.entries(CONFIGS[kind].units)) {
      for (const a of [id, ...def.aliases]) m.set(norm(a), id);
    }
    INDEX.set(kind, m);
  }
  return m;
}

function unitId(kind: MeasureKind, text: string): string {
  if (typeof text !== "string") throw new TypeError("Unit must be a string");
  const id = index(kind).get(norm(text));
  if (!id) {
    throw new RangeError(
      `Unknown ${kind} unit "${text}". Known units: ${Object.keys(CONFIGS[kind].units).join(", ")}`,
    );
  }
  return id;
}

interface Resolved {
  cfg: AnyConfig;
  profile: UnitProfile<string>;
  size: (id: string) => Q;
}

function resolve(
  kind: MeasureKind,
  profileOpt: string | UnitProfile<string> | undefined,
): Resolved {
  const cfg = CONFIGS[kind];
  const key = profileOpt ?? cfg.defaultProfile;
  let profile: UnitProfile<string>;
  if (typeof key === "string") {
    const found = cfg.profiles[key];
    if (!found) {
      throw new RangeError(
        `Unknown ${kind} profile "${key}". Known profiles: ${Object.keys(cfg.profiles).join(", ")}`,
      );
    }
    profile = found;
  } else {
    profile = key;
  }
  return {
    cfg,
    profile,
    size: (id) => {
      const s = profile.units[id];
      if (s === undefined) {
        const have = Object.values(cfg.profiles)
          .filter((p) => p.units[id] !== undefined)
          .map((p) => p.name);
        throw new RangeError(
          `The "${profile.name}" ${kind} profile has no "${id}". Profiles that do: ${have.join(", ") || "none"}`,
        );
      }
      const sz = qParse(s);
      if (sz.n <= 0n) throw new RangeError(`Unit size for "${id}" must be positive`);
      return sz;
    },
  };
}

function checkFd(fd: number | undefined, fallback: number): number {
  const v = fd ?? fallback;
  if (!Number.isInteger(v) || v < 0 || v > 12) {
    throw new RangeError("fractionDigits must be a whole number from 0 to 12");
  }
  return v;
}

function quantity(
  kind: MeasureKind,
  r: Resolved,
  id: string,
  value: Q,
  verified: boolean,
  opts: ConvertOptions<string>,
): Quantity {
  const fd = checkFd(opts.fractionDigits, 4);
  const v = toDecimal(value, fd);
  const def = r.cfg.units[id]!;
  const shown = formatLakh(v, { digits: opts.digits === "en" ? "en" : "bn" });
  return {
    value: v,
    number: Number(v),
    unit: id,
    unitBn: def.bn,
    text: `${shown} ${def.bn}`,
    profile: r.profile.name,
    verified,
  };
}

/** Read "২ বিঘা ৫ কাঠা" or "1 vori 3 ana" into parts and a total in the base unit. */
function readMeasure(
  kind: MeasureKind,
  text: string,
  r: Resolved,
): { parts: { value: Q; unit: string }[]; total: Q } {
  const body = toEnglishDigits(text.normalize("NFC"))
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[,+&;।]|এবং|\band\b/gi, " ");
  const tokens = body.match(/\d+(?:\.\d+)?|\.\d+|[^\d\s]+/gu) ?? [];
  const parts: { value: Q; unit: string }[] = [];
  let total: Q = make(0n, 1n);
  const lookup = index(kind);
  for (let i = 0; i < tokens.length;) {
    const num = tokens[i] as string;
    const w1 = tokens[i + 1];
    if (!/^\.?\d/.test(num) || w1 === undefined || /^\.?\d/.test(w1)) {
      throw new TypeError(`Cannot read a ${kind} measure from "${text}"`);
    }
    const w2 = tokens[i + 2];
    let id = w2 !== undefined && !/^\.?\d/.test(w2) ? lookup.get(norm(w1 + w2)) : undefined;
    i += id === undefined ? 2 : 3;
    id ??= unitId(kind, w1);
    const value = q(num.startsWith(".") ? `0${num}` : num);
    parts.push({ value, unit: id });
    total = add(total, mul(value, r.size(id)));
  }
  if (parts.length === 0) throw new TypeError(`Cannot read a ${kind} measure from "${text}"`);
  return { parts, total };
}

/**
 * Read a measure written the way people say it: "২ বিঘা ৫ কাঠা", "1 vori 3 ana", "৩৩ শতক".
 * Every number needs a unit. The parts are added up in the base unit (square feet or grams).
 */
export function parseMeasure(
  text: string,
  kind: MeasureKind,
  opts: { profile?: string | UnitProfile<string> } = {},
): ParsedMeasure {
  if (typeof text !== "string") throw new TypeError("parseMeasure expects a string");
  if (!(kind in CONFIGS))
    throw new RangeError(`Unknown kind "${String(kind)}", use land, gold or weight`);
  const r = resolve(kind, opts.profile);
  const { parts, total } = readMeasure(kind, text, r);
  return {
    kind,
    parts: parts.map((p) => ({ value: toDecimal(p.value, 12), unit: p.unit })),
    total: toDecimal(total, 12),
    baseUnit: r.cfg.base,
  };
}

/** The value in the base unit, and the units it was written in. */
function toBase(
  kind: MeasureKind,
  r: Resolved,
  value: NumericInput,
  from: string | undefined,
): { total: Q; units: string[] } {
  if (from === undefined) {
    if (typeof value !== "string")
      throw new TypeError("Give a unit to convert from, or text that includes units");
    const { total, parts } = readMeasure(kind, value, r);
    return { total, units: parts.map((p) => p.unit) };
  }
  const id = unitId(kind, from);
  return { total: mul(q(value), r.size(id)), units: [id] };
}

function convert<U extends string>(
  kind: MeasureKind,
  value: NumericInput,
  from: string | undefined,
  to: string,
  opts: ConvertOptions<U>,
): Quantity {
  const r = resolve(kind, opts.profile as string | UnitProfile<string> | undefined);
  const { total, units } = toBase(kind, r, value, from);
  const toId = unitId(kind, to);
  const { verified, unverified = [] } = r.profile;
  const sure = verified && ![...units, toId].some((u) => unverified.includes(u));
  return quantity(kind, r, toId, div(total, r.size(toId)), sure, opts as ConvertOptions<string>);
}

/**
 * Convert land units: কাঠা, বিঘা, শতক/decimal, একর, ছটাক, অযুতাংশ, বর্গফুট, বর্গমিটার, হেক্টর and the
 * regional কানি, গণ্ডা, কড়া, ক্রান্তি. Sizes of the local units differ by region, so conversions use a named
 * profile ("standard" by default); read `LAND_PROFILES` before relying on them.
 * Pass text with units as `value` and `undefined` as `from`: convertLand("২ বিঘা ৫ কাঠা", undefined, "sqft").
 *
 * @example convertLand(5, "কাঠা", "বর্গফুট").value // "3600"
 */
export function convertLand(
  value: NumericInput,
  from: LandUnit | string | undefined,
  to: LandUnit | string,
  opts: ConvertOptions<LandUnit> = {},
): Quantity {
  return convert("land", value, from, to, opts);
}

/** Convert gold weights: ভরি, আনা, রতি, পয়েন্ট, গ্রাম, মিলিগ্রাম. Default profile "bajus" (1 ভরি = 11.664 g). */
export function convertGold(
  value: NumericInput,
  from: GoldUnit | string | undefined,
  to: GoldUnit | string,
  opts: ConvertOptions<GoldUnit> = {},
): Quantity {
  return convert("gold", value, from, to, opts);
}

/** Convert traditional weights: মণ, সের, পোয়া, ছটাক, তোলা, কেজি, গ্রাম. Profiles "standard" and "market". */
export function convertWeight(
  value: NumericInput,
  from: WeightUnit | string | undefined,
  to: WeightUnit | string,
  opts: ConvertOptions<WeightUnit> = {},
): Quantity {
  return convert("weight", value, from, to, opts);
}

/**
 * Break a measure into several units, the way a deed or a jeweller writes it:
 * 1.75 বিঘা into বিঘা and কাঠা is "১ বিঘা ১৫ কাঠা".
 * `value` is a number with `unit`, or text with units (then pass `null` as `unit`).
 */
export function formatMeasure(
  value: NumericInput,
  unit: string | null,
  opts: FormatMeasureOptions,
): { parts: { unit: string; value: string }[]; text: string } {
  const kind = opts.kind;
  if (!(kind in CONFIGS))
    throw new RangeError(`Unknown kind "${String(kind)}", use land, gold or weight`);
  if (!Array.isArray(opts.into) || opts.into.length === 0) {
    throw new RangeError("into needs at least one unit");
  }
  const fd = checkFd(opts.fractionDigits, 2);
  const r = resolve(kind, opts.profile);
  const { total } = toBase(kind, r, value, unit === null ? undefined : unit);
  if (total.n < 0n) throw new RangeError("formatMeasure needs a value of zero or more");
  const ids = [...new Set(opts.into.map((u) => unitId(kind, u)))]
    .map((id) => ({ id, size: r.size(id) }))
    .sort((a, b) => cmp(b.size, a.size));
  let remaining = total;
  const amounts: Q[] = ids.map((u, i) => {
    if (i === ids.length - 1) return div(remaining, u.size);
    const n = make(floor(div(remaining, u.size)), 1n);
    remaining = sub(remaining, mul(n, u.size));
    return n;
  });
  // Rounding the last part can reach the next unit up (19.999 katha at 2 places is 20.00): carry it.
  const lastRounded = (): Q => q(toDecimal(amounts[amounts.length - 1] as Q, fd));
  amounts[amounts.length - 1] = lastRounded();
  for (let i = ids.length - 1; i >= 1; i--) {
    const unitsUp = floor(div(mul(amounts[i] as Q, ids[i]!.size), ids[i - 1]!.size));
    if (unitsUp > 0n) {
      amounts[i - 1] = add(amounts[i - 1] as Q, make(unitsUp, 1n));
      amounts[i] = sub(
        amounts[i] as Q,
        div(mul(make(unitsUp, 1n), ids[i - 1]!.size), ids[i]!.size),
      );
    }
  }
  let shown = ids.map((u, i) => ({ unit: u.id, value: toDecimal(amounts[i] as Q, fd) }));
  const nonZero = shown.filter((p) => !isZero(q(p.value)));
  shown =
    nonZero.length > 0 ? nonZero : [shown[shown.length - 1] as { unit: string; value: string }];
  const digits = opts.digits === "en" ? "en" : "bn";
  const text = shown
    .map((p) => {
      const name = r.cfg.units[p.unit]!.bn;
      const n = opts.words ? toWords(p.value) : formatLakh(p.value, { digits });
      return `${n} ${name}`;
    })
    .join(" ");
  return { parts: shown, text };
}

export type { MeasureKind, UnitProfile } from "./units-data.js";

export interface GoldPriceOptions {
  /** Price of one ভরি, in taka. Required: bangla-kit never ships a price. */
  pricePerVori: NumericInput;
  /** Making charge (মজুরি) as a percent of the metal price. Default 0. */
  makingChargePercent?: NumericInput;
  /** VAT as a percent of metal plus making charge. Default 0: confirm the current rate before using it. */
  vatPercent?: NumericInput;
  profile?: string | UnitProfile<GoldUnit>;
}

export interface GoldPrice {
  /** Weight as a decimal number of ভরি. */
  vori: string;
  base: string;
  making: string;
  vat: string;
  total: string;
  /** e.g. "২,৫৯,৮৭৫ টাকা" (rounded to whole taka, half up). */
  totalText: string;
}

/**
 * Price a piece of gold. `weight` is parts like { vori: 1, ana: 8 }, or text like "১ ভরি ৮ আনা".
 * The price per ভরি is yours to supply; there is no default VAT. All amounts are exact and rounded
 * half up to the paisa.
 *
 * @example goldPrice({ vori: 1, ana: 8 }, { pricePerVori: "150000", makingChargePercent: 10, vatPercent: 5 }).total // "259875"
 */
export function goldPrice(
  weight: Partial<Record<GoldUnit, NumericInput>> | string,
  opts: GoldPriceOptions,
): GoldPrice {
  if (opts === null || typeof opts !== "object" || opts.pricePerVori === undefined) {
    throw new TypeError("goldPrice needs { pricePerVori }");
  }
  const r = resolve("gold", opts.profile as string | UnitProfile<string> | undefined);
  let grams: Q;
  if (typeof weight === "string") {
    grams = readMeasure("gold", weight, r).total;
  } else {
    grams = make(0n, 1n);
    for (const [u, v] of Object.entries(weight)) {
      if (v === undefined) continue;
      grams = add(grams, mul(q(v), r.size(unitId("gold", u))));
    }
  }
  const voriSize = r.size("vori");
  const vori = div(grams, voriSize);
  const nonNegative = (x: Q, name: string): Q => {
    if (x.n < 0n) throw new RangeError(`${name} must be zero or more`);
    return x;
  };
  nonNegative(vori, "weight");
  const price = nonNegative(q(opts.pricePerVori), "pricePerVori");
  const pct = (v: NumericInput | undefined, name: string): Q =>
    div(nonNegative(q(v ?? 0), name), make(100n, 1n));
  const round2 = (x: Q): Q => q(toDecimal(x, 2));
  const base = round2(mul(vori, price));
  const making = round2(mul(base, pct(opts.makingChargePercent, "makingChargePercent")));
  const vat = round2(mul(add(base, making), pct(opts.vatPercent, "vatPercent")));
  const total = add(add(base, making), vat);
  const s = (x: Q): string => toDecimal(x, 2, false);
  return {
    vori: toDecimal(vori, 6),
    base: s(base),
    making: s(making),
    vat: s(vat),
    total: s(total),
    totalText: `${formatLakh(toDecimal(total, 0), { digits: "bn" })} টাকা`,
  };
}
