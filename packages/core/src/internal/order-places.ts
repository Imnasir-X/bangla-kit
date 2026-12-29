import { CITY_AREA_ROWS, DISTRICT_SPELLINGS } from "../city-areas-data.js";
import { DISTRICTS } from "../geo.js";
import { CHATTER, COLOR_WORDS, PRODUCT_WORDS, WEAK_PLACES } from "../packs/orders.js";
import { soundDistance, soundKey } from "../sound.js";
import { UPAZILAS } from "../upazilas.js";
import type { Token } from "./order-text.js";

/** A place that a word can mean. Without a name, it is the district itself. */
interface Place {
  district: string;
  name?: string;
  /** An upazila or a police thana, and not only a neighbourhood. */
  thana: boolean;
}

export interface PlaceHit {
  /** The first token, and the one after the last. */
  from: number;
  to: number;
  places: readonly Place[];
  weight: number;
  /** An ordinary word or a person's name as well, such as তালা or Ruma. */
  weak: boolean;
  /** The spelling is only close to the place, as চাকরি is to Chakaria. */
  close: boolean;
}

export interface FoundArea {
  district: string;
  name?: string;
  sure: boolean;
  others: string[];
  why?: string;
  hits: PlaceHit[];
}

const WEAK_SOUNDS = new Set([...WEAK_PLACES].map(soundKey));
const INDEX = new Map<string, Place[]>();
const EXACT = new Set<string>();
/** Rupgonj is Rupganj. */
const flat = (s: string): string =>
  s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s'’.-]/g, "")
    .replace(/go(?:n|ng)j/g, "ganj");

function add(name: string, place: Place): void {
  const key = soundKey(flat(name));
  const old = INDEX.get(key) ?? [];
  if (!old.some((p) => p.district === place.district && p.name === place.name)) old.push(place);
  INDEX.set(key, old);
  EXACT.add(flat(name));
}
for (const d of DISTRICTS) {
  const extra = DISTRICT_SPELLINGS[d.en]?.split(",") ?? [];
  for (const n of [d.en, d.bn, ...d.aliases, ...extra]) add(n, { district: d.en, thana: false });
}
for (const u of UPAZILAS)
  for (const n of [u.en, u.bn, ...u.aliases])
    add(n, { district: u.district, name: u.en, thana: true });
for (const [district, row] of Object.entries(CITY_AREA_ROWS))
  for (const item of row.split(",")) {
    const thana = item.startsWith("*");
    const names = item.slice(thana ? 1 : 0).split(/[=/]/);
    for (const n of names) add(n, { district, name: names[0] as string, thana });
  }

/** Long names by their first letter, for spellings that are only close. */
const CLOSE = new Map<string, string[]>();
for (const key of INDEX.keys())
  if (key.length >= 6) CLOSE.set(key[0] as string, [...(CLOSE.get(key[0] as string) ?? []), key]);

const samePlaces = (a: string | undefined, b: string): boolean =>
  a !== undefined &&
  INDEX.get(a)!.every((p) =>
    INDEX.get(b)!.some((q) => p.district === q.district && p.name === q.name),
  );
const closeCache = new Map<string, string | undefined>();
/** The one name that sounds almost the same: vowels differ, but at most one consonant does. */
function closest(key: string): string | undefined {
  if (key.length < 6 || key.length > 24) return undefined;
  if (closeCache.has(key)) return closeCache.get(key);
  const limit = key.length >= 9 ? 1 : 0.8;
  let best: string | undefined;
  let score = limit + 0.01;
  let tied = false;
  for (const k of CLOSE.get(key[0] as string) ?? []) {
    if (Math.abs(k.length - key.length) > 3) continue;
    const d = soundDistance(key, k);
    if (d < score) [best, score, tied] = [k, d, false];
    // The Bangla and the English spelling of one place are often equally close.
    else if (d === score && !samePlaces(best, k)) tied = true;
  }
  const out = tied ? undefined : best;
  if (closeCache.size < 5000) closeCache.set(key, out);
  return out;
}

/** দিনাজপুরের, ঢাকায়, Naogaon-e: the word without its ending. */
const ENDING = /^(.{3,}?)(?:ের|এর|তে|ে|র|\u09AF\u09BC|য়|ay|te|er|e|r)$/u;
const THANA = /^(?:thana|upa?[zj]ill?a|upozil+a|থানা|উপজেলা|ps)$/;
const DISTRICT = /^(?:[zj]ill?a|jela|dist|district|জেলা)$/;
const VILLAGE = /^(?:vill?|village|gram|post|po|গ্রাম|পোস্ট|পোষ্ট|ডাকঘর|union|ইউনিয়ন)$/;
const ROAD = /^(?:road|rd|sorok|রোড|সড়ক|highway)$/;
const OUTSIDE = /^(?:baire|bahire|vitore|bhitore|vitor|moddhe|বাইরে|বাহিরে|ভিতরে|ভেতরে)$/;
const SADAR = /^(?:sadar|shodor|sodor|sador|সদর|সদরে)$/;

/** Every place name in the message. */
export function findPlaces(tokens: readonly Token[]): PlaceHit[] {
  const hits: PlaceHit[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const hit = placeAt(tokens, i, hits[hits.length - 1]?.to === i);
    if (!hit) continue;
    hits.push(hit);
    i = hit.to - 1;
  }
  return hits;
}

function placeAt(tokens: readonly Token[], i: number, follows: boolean): PlaceHit | undefined {
  for (let n = 3; n >= 1; n--) {
    const words = tokens.slice(i, i + n);
    if (words.length < n || words.some((w, k) => /^\d/.test(w.t) || (k > 0 && w.first))) continue;
    if (n === 1 && ordinary(words[0] as Token)) return undefined;
    const plain = !words.some(ordinary);
    const joined = flat(words.map((w) => w.t).join(""));
    const bare = ENDING.exec(joined)?.[1];
    const forms = [joined, ...(bare ? [bare] : [])];
    let found = forms.find((f) => EXACT.has(f));
    let places = found === undefined ? undefined : INDEX.get(soundKey(found));
    let weight = 1;
    if (!places) {
      const key = forms.map(soundKey).find((k) => k.length >= 4 && INDEX.has(k));
      const near =
        key ?? (n === 1 && plain ? forms.map(soundKey).map(closest).find(Boolean) : undefined);
      if (near === undefined) continue;
      places = INDEX.get(near) as Place[];
      weight = key === undefined ? 0.7 : 0.9;
      found = joined;
    }
    const to = i + n;
    const before = tokens[i - 1]?.t ?? "";
    const after = tokens[to]?.first ? "" : (tokens[to]?.t ?? "");
    if (OUTSIDE.test(after) || /^(?:inside|outside)$/.test(before)) return undefined;
    // Tangail saree, Rajshahi silk: what it is, not where it goes.
    if (!follows && after && PRODUCT_WORDS.has(after)) return undefined;
    let weak = WEAK_SOUNDS.has(soundKey(found!)) || (weight < 1 && soundKey(joined).length < 5);
    if (THANA.test(before) || THANA.test(after)) {
      places = places.some((p) => p.thana) ? places.filter((p) => p.thana) : places;
      weight *= 2;
      weak = false;
    } else if (DISTRICT.test(before) || DISTRICT.test(after)) {
      places = places.some((p) => !p.name) ? places.filter((p) => !p.name) : places;
      weight *= 2;
      weak = false;
    } else if (VILLAGE.test(before) || (ROAD.test(after) && !/^\d/.test(tokens[to + 1]?.t ?? "")))
      weight *= 0.3;
    // "Banani road 17"
    if (/^(?:road|rd|block|sector|house|রোড|ব্লক|সেক্টর|বাসা)$/.test(after)) weak = false;
    // Mirpur 10 and Mohakhali DOHS are in Dhaka. The other Mirpur is in Kushtia.
    if (
      /^(?:1[0-4]|[1-9]|dohs|ডিওএইচএস)$/.test(after) &&
      places.some((p) => p.district === "Dhaka")
    )
      places = places.filter((p) => p.district === "Dhaka");
    const close = weight === 0.7 || (weight === 0.9 && soundKey(joined).length < 7);
    return { from: i, to, places, weight, weak, close };
  }
  return undefined;
}

const ordinary = ({ t }: Token): boolean =>
  CHATTER.has(t) || COLOR_WORDS.has(t) || PRODUCT_WORDS.has(t) || t.length < 3;

/** Which district and place the names agree on. */
export function chooseArea(
  all: readonly PlaceHit[],
  tokens: readonly Token[],
  /** Words after "address:", where an ordinary word is a place. */
  addressed: ReadonlySet<Token>,
): FoundArea | null {
  const inside = (h: PlaceHit, d: string): boolean => h.places.some((p) => p.district === d);
  const backed = (h: PlaceHit): boolean =>
    addressed.has(tokens[h.from]!) ||
    all.some(
      (o) =>
        o !== h && !o.weak && !(o.close && h.close) && h.places.some((p) => inside(o, p.district)),
    );
  const sound = all.filter((h) => (!h.weak && !h.close) || backed(h));
  const doubt = sound.length === 0;
  const hits = doubt ? all.filter((h) => h.close && !h.weak) : sound;
  if (hits.length === 0) return null;
  const scores = [...new Set(hits.flatMap((h) => h.places.map((p) => p.district)))].map((d) => {
    let score = 0;
    let clash = false;
    for (const h of hits) {
      const own = h.places.filter((p) => p.district === d);
      const whole = h.places.some((p) => !p.name);
      if (own.length) score += h.weight * (own.some((p) => !p.name) ? 3 : 2);
      else {
        score -= h.weight * (whole ? 1.5 : 1);
        clash ||= h.weight >= 0.7;
      }
    }
    return { d, score: d === "Dhaka" ? score + 0.5 : score, clash };
  });
  scores.sort((a, b) => b.score - a.score);
  const { d: district, clash } = scores[0]!;
  const rivals = clash
    ? scores.slice(1, 3)
    : scores.slice(1).filter((s) => scores[0]!.score - s.score < 1);
  const own = hits.filter((h) => inside(h, district));

  const names = own
    .flatMap((h) =>
      h.places
        .filter((p) => p.district === district && p.name)
        // Kishoreganj, Sherpur: the district itself, when it can be.
        .filter(() => !h.places.some((p) => p.district === district && !p.name))
        .map((p) => ({ name: p.name as string, rank: (p.thana ? 2 : 0) + h.weight })),
    )
    .sort((a, b) => b.rank - a.rank);
  let name = names[0]?.name;
  const town = tokens.some((t) => SADAR.test(t.t));
  if (
    (!name && town) ||
    name === "Kotwali" ||
    (!name && tokens.some((t) => /^(?:kotwali|কোতোয়ালী|কোতোয়ালি)$/.test(t.t)))
  ) {
    const sadar = UPAZILAS.find((u) => u.district === district && /Sadar/.test(u.en))?.en;
    if (!CITY_AREA_ROWS[district]?.includes("*Kotwali")) name = sadar ?? name;
    else name ??= sadar;
  }
  const label = (d: string): string => {
    const p = hits.flatMap((h) => h.places).find((x) => x.district === d && x.name);
    return p ? `${p.name}, ${d}` : d;
  };
  const second = names.find((x) => x.name !== name && names[0]!.rank - x.rank < 0.5 && x.rank >= 2);
  const others = [
    ...rivals.map((r) => label(r.d)),
    ...(second ? [`${second.name}, ${district}`] : []),
  ];
  const why = doubt
    ? "The spelling is only close to this place"
    : clash
      ? "The places are in different districts"
      : rivals.length
        ? "More than one district has a place with this name"
        : second
          ? "Two areas are named"
          : name
            ? undefined
            : "No thana or upazila is named";
  return { district, name, sure: !doubt && !clash && others.length === 0, others, why, hits };
}
