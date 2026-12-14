export type DivisionName =
  "Barishal" | "Chattogram" | "Dhaka" | "Khulna" | "Mymensingh" | "Rajshahi" | "Rangpur" | "Sylhet";

export interface Division {
  en: DivisionName;
  bn: string;
  /** Older or alternative English spellings. */
  aliases: readonly string[];
}

export interface District {
  /** Official English name (2018 spellings). */
  en: string;
  bn: string;
  division: DivisionName;
  /** Older or alternative English spellings, accepted by findDistrict. */
  aliases: readonly string[];
}

/** The 8 divisions of Bangladesh. */
export const DIVISIONS: readonly Division[] = Object.freeze([
  { en: "Barishal", bn: "বরিশাল", aliases: ["Barisal"] },
  { en: "Chattogram", bn: "চট্টগ্রাম", aliases: ["Chittagong"] },
  { en: "Dhaka", bn: "ঢাকা", aliases: [] },
  { en: "Khulna", bn: "খুলনা", aliases: [] },
  { en: "Mymensingh", bn: "ময়মনসিংহ", aliases: [] },
  { en: "Rajshahi", bn: "রাজশাহী", aliases: [] },
  { en: "Rangpur", bn: "রংপুর", aliases: [] },
  { en: "Sylhet", bn: "সিলেট", aliases: [] },
] as Division[]);

const d = (en: string, bn: string, division: DivisionName, aliases: string[] = []): District => ({
  en,
  bn,
  division,
  aliases,
});

/** The 64 districts of Bangladesh, grouped by division. */
export const DISTRICTS: readonly District[] = Object.freeze([
  // Barishal (6)
  d("Barguna", "বরগুনা", "Barishal"),
  d("Barishal", "বরিশাল", "Barishal", ["Barisal"]),
  d("Bhola", "ভোলা", "Barishal"),
  d("Jhalokati", "ঝালকাঠি", "Barishal", ["Jhalakathi", "Jhalokathi"]),
  d("Patuakhali", "পটুয়াখালী", "Barishal"),
  d("Pirojpur", "পিরোজপুর", "Barishal"),
  // Chattogram (11)
  d("Bandarban", "বান্দরবান", "Chattogram"),
  d("Brahmanbaria", "ব্রাহ্মণবাড়িয়া", "Chattogram"),
  d("Chandpur", "চাঁদপুর", "Chattogram"),
  d("Chattogram", "চট্টগ্রাম", "Chattogram", ["Chittagong"]),
  d("Cox's Bazar", "কক্সবাজার", "Chattogram", ["Coxs Bazar", "Cox Bazar"]),
  d("Cumilla", "কুমিল্লা", "Chattogram", ["Comilla"]),
  d("Feni", "ফেনী", "Chattogram"),
  d("Khagrachhari", "খাগড়াছড়ি", "Chattogram", ["Khagrachari"]),
  d("Lakshmipur", "লক্ষ্মীপুর", "Chattogram", ["Laxmipur"]),
  d("Noakhali", "নোয়াখালী", "Chattogram"),
  d("Rangamati", "রাঙ্গামাটি", "Chattogram"),
  // Dhaka (13)
  d("Dhaka", "ঢাকা", "Dhaka"),
  d("Faridpur", "ফরিদপুর", "Dhaka"),
  d("Gazipur", "গাজীপুর", "Dhaka"),
  d("Gopalganj", "গোপালগঞ্জ", "Dhaka"),
  d("Kishoreganj", "কিশোরগঞ্জ", "Dhaka", ["Kishorganj"]),
  d("Madaripur", "মাদারীপুর", "Dhaka"),
  d("Manikganj", "মানিকগঞ্জ", "Dhaka"),
  d("Munshiganj", "মুন্সীগঞ্জ", "Dhaka"),
  d("Narayanganj", "নারায়ণগঞ্জ", "Dhaka"),
  d("Narsingdi", "নরসিংদী", "Dhaka"),
  d("Rajbari", "রাজবাড়ী", "Dhaka"),
  d("Shariatpur", "শরীয়তপুর", "Dhaka"),
  d("Tangail", "টাঙ্গাইল", "Dhaka"),
  // Khulna (10)
  d("Bagerhat", "বাগেরহাট", "Khulna"),
  d("Chuadanga", "চুয়াডাঙ্গা", "Khulna"),
  d("Jashore", "যশোর", "Khulna", ["Jessore"]),
  d("Jhenaidah", "ঝিনাইদহ", "Khulna"),
  d("Khulna", "খুলনা", "Khulna"),
  d("Kushtia", "কুষ্টিয়া", "Khulna"),
  d("Magura", "মাগুরা", "Khulna"),
  d("Meherpur", "মেহেরপুর", "Khulna"),
  d("Narail", "নড়াইল", "Khulna"),
  d("Satkhira", "সাতক্ষীরা", "Khulna"),
  // Mymensingh (4)
  d("Jamalpur", "জামালপুর", "Mymensingh"),
  d("Mymensingh", "ময়মনসিংহ", "Mymensingh"),
  d("Netrokona", "নেত্রকোণা", "Mymensingh", ["Netrakona"]),
  d("Sherpur", "শেরপুর", "Mymensingh"),
  // Rajshahi (8)
  d("Bogura", "বগুড়া", "Rajshahi", ["Bogra"]),
  d("Chapai Nawabganj", "চাঁপাইনবাবগঞ্জ", "Rajshahi", ["Chapainawabganj", "Nawabganj"]),
  d("Joypurhat", "জয়পুরহাট", "Rajshahi"),
  d("Naogaon", "নওগাঁ", "Rajshahi"),
  d("Natore", "নাটোর", "Rajshahi"),
  d("Pabna", "পাবনা", "Rajshahi"),
  d("Rajshahi", "রাজশাহী", "Rajshahi"),
  d("Sirajganj", "সিরাজগঞ্জ", "Rajshahi"),
  // Rangpur (8)
  d("Dinajpur", "দিনাজপুর", "Rangpur"),
  d("Gaibandha", "গাইবান্ধা", "Rangpur"),
  d("Kurigram", "কুড়িগ্রাম", "Rangpur"),
  d("Lalmonirhat", "লালমনিরহাট", "Rangpur"),
  d("Nilphamari", "নীলফামারী", "Rangpur"),
  d("Panchagarh", "পঞ্চগড়", "Rangpur"),
  d("Rangpur", "রংপুর", "Rangpur"),
  d("Thakurgaon", "ঠাকুরগাঁও", "Rangpur"),
  // Sylhet (4)
  d("Habiganj", "হবিগঞ্জ", "Sylhet"),
  d("Moulvibazar", "মৌলভীবাজার", "Sylhet", ["Maulvibazar"]),
  d("Sunamganj", "সুনামগঞ্জ", "Sylhet"),
  d("Sylhet", "সিলেট", "Sylhet"),
]);

const key = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s'’.-]/g, "")
    .replace(/(জেলা|district|বিভাগ|division)$/u, "");

function buildIndex<T extends { en: string; bn: string; aliases: readonly string[] }>(
  items: readonly T[],
): Map<string, T> {
  const m = new Map<string, T>();
  for (const it of items) for (const n of [it.en, it.bn, ...it.aliases]) m.set(key(n), it);
  return m;
}

const DISTRICT_INDEX = buildIndex(DISTRICTS);
const DIVISION_INDEX = buildIndex(DIVISIONS);

/**
 * Find a district by its English name, Bangla name or an old spelling
 * ("Comilla", "কুমিল্লা", "Cumilla district"). Case, spaces and apostrophes are ignored.
 * Returns undefined when there is no match.
 */
export function findDistrict(name: string): District | undefined {
  if (typeof name !== "string") throw new TypeError("findDistrict expects a string");
  return DISTRICT_INDEX.get(key(name));
}

/** Find a division by English name, Bangla name or old spelling. */
export function findDivision(name: string): Division | undefined {
  if (typeof name !== "string") throw new TypeError("findDivision expects a string");
  return DIVISION_INDEX.get(key(name));
}

/** All districts in a division, given by any name findDivision accepts. Throws if unknown. */
export function districtsOf(division: string): District[] {
  const div = findDivision(division);
  if (!div) throw new RangeError(`Unknown division "${division}"`);
  return DISTRICTS.filter((x) => x.division === div.en);
}
