// Unit names, aliases and profiles for land, gold and traditional weight in Bangladesh.
//
// Sizes are exact fractions of the base unit (land: square foot, gold and weight: gram), written
// as "720", "435.6" or "11.664/16". `verified: false` and `unverified` mark values that need a source
// before anyone relies on them. How each value was checked: docs/VERIFY.md. Nothing here is fetched at runtime.

export type MeasureKind = "land" | "gold" | "weight";

export type LandUnit =
  | "sqft"
  | "sqm"
  | "sqyd"
  | "ojutangsho"
  | "decimal"
  | "chhatak"
  | "katha"
  | "bigha"
  | "acre"
  | "hectare"
  | "kani"
  | "ganda"
  | "kora"
  | "kranti";
export type GoldUnit = "vori" | "ana" | "roti" | "point" | "gram" | "mg";
export type WeightUnit = "maund" | "seer" | "poa" | "chhatak" | "tola" | "kg" | "g";

export interface UnitProfile<U extends string> {
  name: string;
  description: string;
  /** Exact size of each unit in the base unit (land: square foot; gold and weight: gram). */
  units: Partial<Record<U, string>>;
  /** False when the values have not been checked against a published source. */
  verified: boolean;
  /** Units of a verified profile that still have no published source. */
  unverified?: readonly U[];
  /** Where the values come from, or what still needs checking. */
  source: string;
}

export interface UnitDef {
  bn: string;
  aliases: string[];
}

export interface KindConfig<U extends string> {
  kind: MeasureKind;
  base: U;
  units: Record<U, UnitDef>;
  profiles: Record<string, UnitProfile<U>>;
  defaultProfile: string;
}

// Exact conversions from the foot (0.3048 m) and the acre (43,560 square feet).
const LAND_EXACT: Partial<Record<LandUnit, string>> = {
  sqft: "1",
  sqyd: "9",
  sqm: "100000000/9290304",
  hectare: "1000000000000/9290304",
  acre: "43560",
  decimal: "435.6",
  ojutangsho: "4.356",
};

export const LAND_PROFILES: Readonly<
  Record<"standard" | "decimal33" | "chattogram", UnitProfile<LandUnit>>
> = Object.freeze({
  standard: {
    name: "standard",
    description:
      "1 কাঠা = 720 sq ft, 1 ছটাক = 45 sq ft, 1 বিঘা = 20 কাঠা = 14,400 sq ft (common in Dhaka).",
    units: { ...LAND_EXACT, katha: "720", chhatak: "45", bigha: "14400" },
    verified: true,
    unverified: ["katha", "bigha", "chhatak"],
    source:
      "Acre, decimal, square metre and hectare are exact. কাঠা and বিঘা are given for Bangladesh by Wikipedia (Katha), and still need an official source.",
  },
  decimal33: {
    name: "decimal33",
    description: "1 বিঘা = 33 শতক and 1 কাঠা = 1.65 শতক (a practice in many districts).",
    units: { ...LAND_EXACT, katha: "718.74", chhatak: "718.74/16", bigha: "14374.8" },
    verified: true,
    unverified: ["chhatak"],
    source:
      "Banglapedia, Agrometrology: 1 বিঘা = 33 শতক = 20 কাঠা in Rajshahi, Bogura and Gaibandha, and a 33 শতক বিঘা in Pabna, Kushtia and Mymensingh. Other districts differ.",
  },
  chattogram: {
    name: "chattogram",
    description:
      "Regional কানি, গণ্ডা, কড়া and ক্রান্তি, with the small কানি of 40 শতক. A কানি of 160 শতক is also used there.",
    units: {
      ...LAND_EXACT,
      kani: "17424",
      ganda: "17424/20",
      kora: "17424/80",
      kranti: "17424/240",
    },
    verified: true,
    unverified: ["kora", "kranti"],
    source:
      "Banglapedia, Agrometrology: in Chattogram 1 কানি is 160 or 40 শতক, and the গণ্ডা of the small one is 2 শতক. Ask which কানি is meant.",
  },
});

export const GOLD_PROFILES: Readonly<Record<"bajus" | "tola", UnitProfile<GoldUnit>>> =
  Object.freeze({
    bajus: {
      name: "bajus",
      description:
        "1 ভরি = 11.664 g = 16 আনা, 1 আনা = 6 রতি, 1 রতি = 10 পয়েন্ট (jewellers' convention).",
      units: {
        vori: "11.664",
        ana: "11.664/16",
        roti: "11.664/96",
        point: "11.664/960",
        gram: "1",
        mg: "0.001",
      },
      verified: true,
      unverified: ["point"],
      source:
        "BAJUS prices per ভরি (The Financial Express, August 2026) are whole prices per gram times 11.664, in 8 of 8 cases. আনা and রতি: published jewellers' tables of 0.729 g and 0.1215 g.",
    },
    tola: {
      name: "tola",
      description: "1 ভরি = 1 তোলা = 180 grains = 11.6638038 g exactly.",
      units: {
        vori: "11.6638038",
        ana: "11.6638038/16",
        roti: "11.6638038/96",
        point: "11.6638038/960",
        gram: "1",
        mg: "0.001",
      },
      verified: true,
      source: "180 grains × 0.06479891 g per grain (the grain is defined exactly).",
    },
  });

export const WEIGHT_PROFILES: Readonly<Record<"standard" | "market", UnitProfile<WeightUnit>>> =
  Object.freeze({
    standard: {
      name: "standard",
      description: "1 তোলা = 11.6638038 g, 1 সের = 80 তোলা, 1 মণ = 40 সের (37.324 kg).",
      units: {
        tola: "11.6638038",
        seer: "933.104304",
        maund: "37324.17216",
        poa: "933.104304/4",
        chhatak: "933.104304/16",
        kg: "1000",
        g: "1",
      },
      verified: true,
      unverified: ["poa"],
      source:
        "The Bengal standard of 1833: 180 grains to the তোলা, 5 তোলা to the ছটাক, 16 ছটাক to the সের, 40 সের to the মণ. Banglapedia also gives 80 তোলা and 40 সের.",
    },
    market: {
      name: "market",
      description: "Markets round 1 সের to 1 kg and 1 মণ to 40 kg.",
      units: {
        tola: "11.6638038",
        seer: "1000",
        maund: "40000",
        poa: "250",
        chhatak: "62.5",
        kg: "1000",
        g: "1",
      },
      verified: false,
      source: "Common trade rounding. Needs checking.",
    },
  });

export const LAND: KindConfig<LandUnit> = {
  kind: "land",
  base: "sqft",
  defaultProfile: "standard",
  profiles: LAND_PROFILES,
  units: {
    sqft: {
      bn: "বর্গফুট",
      aliases: [
        "বর্গফুট",
        "বর্গফিট",
        "স্কয়ারফুট",
        "স্কয়ারফিট",
        "sqft",
        "sft",
        "ft2",
        "squarefeet",
        "squarefoot",
        "sqfeet",
      ],
    },
    sqm: {
      bn: "বর্গমিটার",
      aliases: ["বর্গমিটার", "sqm", "m2", "squaremeter", "squaremetre", "squaremeters"],
    },
    sqyd: { bn: "বর্গগজ", aliases: ["বর্গগজ", "sqyd", "squareyard", "squareyards"] },
    ojutangsho: { bn: "অযুতাংশ", aliases: ["অযুতাংশ", "ojutangsho"] },
    decimal: {
      bn: "শতক",
      aliases: [
        "শতক",
        "শতাংশ",
        "ডেসিমাল",
        "ডিসিমাল",
        "decimal",
        "decimals",
        "dec",
        "shotok",
        "shatak",
      ],
    },
    chhatak: { bn: "ছটাক", aliases: ["ছটাক", "chhatak", "chatak", "chotak"] },
    katha: { bn: "কাঠা", aliases: ["কাঠা", "katha", "kata", "cottah"] },
    bigha: { bn: "বিঘা", aliases: ["বিঘা", "bigha", "bigah"] },
    acre: { bn: "একর", aliases: ["একর", "acre", "acres"] },
    hectare: { bn: "হেক্টর", aliases: ["হেক্টর", "হেক্টার", "hectare", "hectares", "ha"] },
    kani: { bn: "কানি", aliases: ["কানি", "kani"] },
    ganda: { bn: "গণ্ডা", aliases: ["গণ্ডা", "গন্ডা", "ganda"] },
    kora: { bn: "কড়া", aliases: ["কড়া", "kora"] },
    kranti: { bn: "ক্রান্তি", aliases: ["ক্রান্তি", "kranti"] },
  },
};

export const GOLD: KindConfig<GoldUnit> = {
  kind: "gold",
  base: "gram",
  defaultProfile: "bajus",
  profiles: GOLD_PROFILES,
  units: {
    vori: {
      bn: "ভরি",
      aliases: ["ভরি", "ভোরি", "তোলা", "vori", "bhori", "bhori", "vhori", "tola"],
    },
    ana: { bn: "আনা", aliases: ["আনা", "ana", "anna"] },
    roti: { bn: "রতি", aliases: ["রতি", "roti", "rati"] },
    point: { bn: "পয়েন্ট", aliases: ["পয়েন্ট", "point", "pt"] },
    gram: { bn: "গ্রাম", aliases: ["গ্রাম", "gram", "grams", "gm", "g"] },
    mg: { bn: "মিলিগ্রাম", aliases: ["মিলিগ্রাম", "mg", "milligram"] },
  },
};

export const WEIGHT: KindConfig<WeightUnit> = {
  kind: "weight",
  base: "g",
  defaultProfile: "standard",
  profiles: WEIGHT_PROFILES,
  units: {
    maund: { bn: "মণ", aliases: ["মণ", "মন", "maund", "mon"] },
    seer: { bn: "সের", aliases: ["সের", "seer", "ser"] },
    poa: { bn: "পোয়া", aliases: ["পোয়া", "poa", "powa"] },
    chhatak: { bn: "ছটাক", aliases: ["ছটাক", "chhatak", "chatak"] },
    tola: { bn: "তোলা", aliases: ["তোলা", "tola"] },
    kg: {
      bn: "কেজি",
      aliases: ["কেজি", "কিলো", "কিলোগ্রাম", "kg", "kgs", "kilo", "kilogram", "kilograms"],
    },
    g: { bn: "গ্রাম", aliases: ["গ্রাম", "gram", "grams", "gm", "g"] },
  },
};
