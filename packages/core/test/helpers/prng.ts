// Test helpers: a seeded random generator, so "random" tests are reproducible.

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)] as T;
}

const CONS = [..."কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ"];
const KARS = [..."ািীুূৃেৈোৌ"];
const VOWELS = [..."অআইঈউঊএঐওঔ"];
const MODS = [..."ঁংঃ"];

/** A random valid Bangla word of 1 to 4 clusters (NFC). */
export function randomBanglaWord(rand: () => number): string {
  const n = 1 + Math.floor(rand() * 4);
  let w = "";
  for (let i = 0; i < n; i++) {
    if (rand() < 0.1) {
      w += pick(rand, VOWELS);
      continue;
    }
    if (rand() < 0.1) w += "র্";
    w += pick(rand, CONS);
    if (rand() < 0.25) w += "্" + pick(rand, CONS);
    if (rand() < 0.6) w += pick(rand, KARS);
    if (rand() < 0.08) w += pick(rand, MODS);
  }
  return w.normalize("NFC");
}

/** Random text: Bangla words, English words, digits, punctuation and emoji. */
export function randomText(rand: () => number, words: number): string {
  const extras = ["hello", "123", "১২৩", ",", "।", "😀", "👨‍👩‍👧", "🇧🇩", "e\u0301"];
  const parts: string[] = [];
  for (let i = 0; i < words; i++) {
    parts.push(rand() < 0.75 ? randomBanglaWord(rand) : pick(rand, extras));
  }
  return parts.join(" ");
}

/** Random text with junk injected: invisible characters, stray joiners, doubled signs. */
export function randomJunkText(rand: () => number, words: number): string {
  const junk = [
    "\u200B",
    "\u200D",
    "\u200C",
    "\u00A0",
    "\uFEFF",
    "্্",
    "া",
    "ি",
    "ে",
    "\u09BC",
    "|",
    "\u09F7",
  ];
  let s = randomText(rand, words);
  const injections = 1 + Math.floor(rand() * 4);
  for (let i = 0; i < injections; i++) {
    const at = Math.floor(rand() * (s.length + 1));
    s = s.slice(0, at) + pick(rand, junk) + s.slice(at);
  }
  return s;
}
