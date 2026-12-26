// Reads the file that scripts/pack-model.mjs makes.

const MAGIC = 0x4b4e4c42;
const VERSION = 2;
const SECTIONS = 12;
/** Costs in the file are whole numbers. One step is 1/12 of a natural logarithm. */
export const STEPS = 12;

/** How a Bangla letter is written, seen between two other letters. */
export interface Habit {
  /** Added to the cost from the shorter context, for a spelling that is not listed here. */
  lean: number;
  /** The spellings, by their number in `pieces`, and what each costs. */
  ids: readonly number[];
  costs: readonly number[];
}

/** Bangla letters fit in 7 bits here. 0 stands for the start or the end of a word,
 * and 127, which is not a letter, for any letter. */
export const habitKey = (before: number, letter: number, after: number): number =>
  ((before & 127) << 14) | ((letter & 127) << 7) | (after & 127);

export interface Model {
  words: readonly string[];
  /** English words that people mix in: how rare each is, and the Bangla words for it with their costs. */
  english: ReadonlyMap<string, { rare: number; ways: readonly (readonly [number, number])[] }>;
  /** How rare a word is, for every word and then the start and the end of a sentence. */
  single: Uint8Array;
  /** The followers of word `a` are at pairAt[a] up to pairAt[a + 1]. */
  pairAt: Uint32Array;
  pairNext: Uint32Array;
  pairCost: Uint8Array;
  /** Cost of falling back to a shorter context, with 128 for nothing. */
  pairLeft: Uint8Array;
  /** The followers of a pair, by the place of the pair. */
  tripleAt: Uint32Array;
  tripleNext: Uint32Array;
  tripleCost: Uint8Array;
  tripleLeft: Uint8Array;
  /** Groups of English letters that stand for a Bangla letter. */
  pieces: ReadonlyMap<string, number>;
  /** By the letter, by the letter and the next one, and by the letters on both sides. */
  habits: readonly [
    ReadonlyMap<number, Habit>,
    ReadonlyMap<number, Habit>,
    ReadonlyMap<number, Habit>,
  ];
}

function readHabits(text: string): Pick<Model, "pieces" | "habits"> {
  const pieces = new Map<string, number>();
  const code = (c: string | undefined): number =>
    c === undefined || c === "." ? 0 : c.charCodeAt(0);
  const habits = text.split("\n\n").map((level, n) => {
    const out = new Map<number, Habit>();
    for (const line of level.split("\n")) {
      const [context, lean, ...list] = line.split(" ") as [string, string, ...string[]];
      const ids: number[] = [];
      const costs: number[] = [];
      for (const item of list) {
        const at = item.search(/\d/);
        const piece = item.slice(0, at);
        let id = pieces.get(piece);
        if (id === undefined) pieces.set(piece, (id = pieces.size));
        ids.push(id);
        costs.push(Number(item.slice(at)));
      }
      const [x, y, z] = context;
      const key =
        n === 0
          ? habitKey(127, code(x), 127)
          : n === 1
            ? habitKey(127, code(x), code(y))
            : habitKey(code(x), code(y), code(z));
      out.set(key, { lean: Number(lean), ids, costs });
    }
    return out;
  });
  return { pieces, habits: habits as unknown as Model["habits"] };
}

function readEnglish(text: string): Model["english"] {
  return new Map(
    text.split("\n").map((line) => {
      const [word, rare, ...ways] = line.split(" ") as [string, string, ...string[]];
      return [
        word,
        {
          rare: Number(rare),
          ways: ways.map((way) => way.split(":").map(Number) as [number, number]),
        },
      ];
    }),
  );
}

/** Numbers of seven bits a byte, the lowest first. */
function readNumbers(bytes: Uint8Array): Uint32Array {
  let n = 0;
  for (const b of bytes) if (b < 128) n++;
  const out = new Uint32Array(n);
  let at = 0;
  let value = 0;
  let shift = 0;
  for (const b of bytes) {
    value += (b & 127) * 2 ** shift;
    shift += 7;
    if (b < 128) {
      out[at++] = value;
      value = shift = 0;
    }
  }
  return out;
}

/** Turns "how many" into "from where", and the steps between followers into the followers. */
function unpack(counts: Uint32Array, next: Uint32Array): Uint32Array {
  const at = new Uint32Array(counts.length + 1);
  let end = 0;
  for (let i = 0; i < counts.length; i++) {
    let last = 0;
    for (let j = 0; j < (counts[i] as number); j++, end++)
      last = next[end] = last + (next[end] as number);
    at[i + 1] = end;
  }
  return at;
}

export function readModel(bytes: Uint8Array): Model {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = 12 + SECTIONS * 4;
  if (bytes.length < start || view.getUint32(0, true) !== MAGIC)
    throw new Error("This is not a Banglish model file.");
  if (view.getUint32(4, true) !== VERSION)
    throw new Error("This Banglish model file is for another version of bangla-kit-banglish.");
  const total = view.getUint32(8, true);
  const parts: Uint8Array[] = [];
  let from = start;
  for (let i = 0; i < SECTIONS; i++) {
    const size = view.getUint32(12 + i * 4, true);
    parts.push(bytes.subarray(from, from + size));
    from += size;
  }
  if (from !== bytes.length) throw new Error("The Banglish model file is not complete.");
  const [spelling, english, front, single, pairCount, pairStep, pairCost, pairLeft, ...triples] =
    parts as [
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
      ...Uint8Array[],
    ];
  const [tripleCount, tripleStep, tripleCost, tripleLeft] = triples as [
    Uint8Array,
    Uint8Array,
    Uint8Array,
    Uint8Array,
  ];
  const text = new TextDecoder();
  const words: string[] = [];
  let word = "";
  for (const [, same, rest] of text.decode(front).matchAll(/(\d)([^\d]+)/g)) {
    word = word.slice(0, Number(same)) + (rest as string);
    words.push(word);
  }
  if (words.length !== total) throw new Error("The Banglish model file is damaged.");
  const pairNext = readNumbers(pairStep);
  const pairAt = unpack(readNumbers(pairCount), pairNext);
  const tripleNext = readNumbers(tripleStep);
  const perPair = readNumbers(tripleCount);
  const tripleAt = unpack(perPair, tripleNext);
  // Only pairs that have followers say what is left for the others.
  const left = new Uint8Array(perPair.length).fill(128);
  for (let i = 0, j = 0; i < perPair.length; i++)
    if (perPair[i] !== 0) left[i] = tripleLeft[j++] as number;
  return {
    words,
    english: readEnglish(text.decode(english)),
    single,
    pairAt,
    pairNext,
    pairCost,
    pairLeft,
    tripleAt,
    tripleNext,
    tripleCost,
    tripleLeft: left,
    ...readHabits(text.decode(spelling)),
  };
}

/** How unlikely word `c` is after `a` and `b`. An unknown word before it is -1. */
export function wordCost(m: Model, a: number, b: number, c: number): number {
  let cost = 0;
  if (b >= 0) {
    if (a >= 0) {
      const pair = find(m.pairNext, m.pairAt[a] as number, m.pairAt[a + 1] as number, b);
      if (pair >= 0) {
        const at = find(
          m.tripleNext,
          m.tripleAt[pair] as number,
          m.tripleAt[pair + 1] as number,
          c,
        );
        if (at >= 0) return m.tripleCost[at] as number;
        cost += (m.tripleLeft[pair] as number) - 128;
      }
    }
    const at = find(m.pairNext, m.pairAt[b] as number, m.pairAt[b + 1] as number, c);
    if (at >= 0) return cost + (m.pairCost[at] as number);
    cost += (m.pairLeft[b] as number) - 128;
  }
  return cost + (m.single[c] as number);
}

function find(list: Uint32Array, from: number, to: number, want: number): number {
  while (from < to) {
    const mid = (from + to) >> 1;
    const x = list[mid] as number;
    if (x === want) return mid;
    if (x < want) from = mid + 1;
    else to = mid;
  }
  return -1;
}
