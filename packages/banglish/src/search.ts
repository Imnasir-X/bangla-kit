import { STEPS, habitKey, type Habit, type Model } from "./model.js";

// Finds the words of the list that a Banglish spelling can stand for. The list is a tree of letters.
// The search reads the Banglish from left to right. At every letter it keeps only the best places in the
// tree, by how well the spelling fits so far and how common the best word further on is.

const LONGEST_PIECE = 5;
/** Words are typed again and again, so what was found for them is kept. */
const MOST_KEPT = 20_000;
const WIDE = LONGEST_PIECE + 1;
const FLOOR = -Math.log(1e-4) * STEPS;
const FLOOR_LETTER = -Math.log(0.12) * STEPS;

export interface Tuning {
  /** How many places in the tree are kept at each letter. */
  beam: number;
  /** Places this much worse than the best one are dropped. */
  behind: number;
  /** How much being a common word counts during the search. */
  common: number;
  /** Words given back at most. */
  most: number;
}
export const TUNING: Tuning = { beam: 120, behind: 110, common: 0.5, most: 16 };

export interface Match {
  /** Its number in the word list. */
  word: number;
  /** How badly the spelling fits. */
  cost: number;
}

/** Stands for "any letter" where tables are kept. U+09FF is not a Bangla letter. */
const ANY = 127;

export class SpellingSearch {
  /** For every place in the tree: its letter, its first child, and the word that ends there or -1. */
  private readonly letter: Uint8Array;
  private readonly child: Uint32Array;
  private readonly word: Int32Array;
  private readonly parent: Uint32Array;
  /** What the most common word at or below this place adds to the cost. */
  private readonly ahead: Float32Array;

  // Working memory, used again for every word. Costs are kept for the next few points of the Banglish.
  private readonly costs: Float32Array[];
  private readonly touched: number[][] = Array.from({ length: WIDE }, () => []);
  private rows = new Float32Array(1 << 14);
  private size = 0;
  private used = 0;
  private readonly tableOf = new Int32Array(1 << 21).fill(-1);
  private readonly usedKeys: number[] = [];
  /** Where in a table the cost of each piece belongs, as chains. */
  private readonly firstAt: Int32Array;
  private nextAt = new Int32Array(0);
  private readonly usedIds: number[] = [];

  constructor(
    private readonly model: Model,
    private readonly tuning: Tuning = TUNING,
  ) {
    const { words, single } = model;
    // Level by level, so that the children of one place are side by side. A place is a run of the list.
    const letter: number[] = [0];
    const child: number[] = [];
    const word: number[] = [];
    const parent: number[] = [0];
    const from: number[] = [0];
    const to: number[] = [words.length];
    const depth: number[] = [0];
    for (let n = 0; n < letter.length; n++) {
      const d = depth[n] as number;
      let i = from[n] as number;
      const end = to[n] as number;
      word.push(i < end && (words[i] as string).length === d ? i++ : -1);
      child.push(letter.length);
      while (i < end) {
        const c = (words[i] as string).charCodeAt(d);
        let j = i + 1;
        while (j < end && (words[j] as string).charCodeAt(d) === c) j++;
        letter.push(c & 127);
        parent.push(n);
        from.push(i);
        to.push(j);
        depth.push(d + 1);
        i = j;
      }
    }
    child.push(letter.length);
    this.letter = Uint8Array.from(letter);
    this.child = Uint32Array.from(child);
    this.word = Int32Array.from(word);
    this.parent = Uint32Array.from(parent);
    const best = new Uint8Array(letter.length);
    for (let n = letter.length - 1; n >= 0; n--) {
      let low = word[n] === -1 ? 255 : (single[word[n] as number] as number);
      for (let c = child[n] as number; c < (child[n + 1] as number); c++)
        low = Math.min(low, best[c] as number);
      best[n] = low;
    }
    this.firstAt = new Int32Array(model.pieces.size).fill(-1);
    this.ahead = Float32Array.from(best, (x) => x * tuning.common);
    this.costs = Array.from({ length: WIDE }, () => new Float32Array(letter.length).fill(Infinity));
  }

  /** A table with what `habit` says, and the costs of the table at `base` for all it does not say. */
  private derive(base: number, habit: Habit | undefined): number {
    if (habit === undefined) return base;
    const at = this.used;
    this.used += this.size;
    if (this.used > this.rows.length) {
      const more = new Float32Array(this.rows.length * 2);
      more.set(this.rows);
      this.rows = more;
    }
    const { rows, size, firstAt, nextAt } = this;
    for (let i = 0; i < size; i++) rows[at + i] = (rows[base + i] as number) + habit.lean;
    for (let k = 0; k < habit.ids.length; k++)
      for (let i = firstAt[habit.ids[k] as number] as number; i >= 0; i = nextAt[i] as number)
        rows[at + i] = habit.costs[k] as number;
    return at;
  }

  /** Where the costs are for one letter between two others: six for every point of the Banglish word. */
  private table(before: number, now: number, after: number): number {
    const key = habitKey(before, now, after);
    const old = this.tableOf[key] as number;
    if (old >= 0) return old;
    const [byLetter, byNext, byBoth] = this.model.habits;
    let at = 0;
    if (before !== ANY) {
      at = this.derive(this.table(ANY, now, after), byBoth.get(key));
    } else if (after !== ANY) {
      at = this.derive(this.table(ANY, now, ANY), byNext.get(key));
    } else at = this.derive(0, byLetter.get(key));
    this.usedKeys.push(key);
    this.tableOf[key] = at;
    return at;
  }

  /** Gets the working memory ready for a word, with the costs of what was never seen in table 0. */
  private start(roman: string): void {
    const m = roman.length;
    this.size = this.used = (m + 1) * WIDE;
    while (this.rows.length < this.used) this.rows = new Float32Array(this.rows.length * 2);
    this.nextAt = new Int32Array(this.size).fill(-1);
    for (let j = 0; j <= m; j++)
      for (let l = 0; l < WIDE; l++) {
        const i = j * WIDE + l;
        this.rows[i] = FLOOR + FLOOR_LETTER * l;
        const id = j + l <= m ? this.model.pieces.get(roman.slice(j, j + l)) : undefined;
        if (id === undefined) continue;
        this.nextAt[i] = this.firstAt[id] as number;
        this.firstAt[id] = i;
        this.usedIds.push(id);
      }
  }

  private costAt(i: number): number {
    return this.rows[i] as number;
  }

  private finish(): void {
    for (const key of this.usedKeys) this.tableOf[key] = -1;
    for (const id of this.usedIds) this.firstAt[id] = -1;
    this.usedKeys.length = this.usedIds.length = 0;
  }

  private readonly known = new Map<string, readonly Match[]>();

  /** The best matches first. */
  find(roman: string): readonly Match[] {
    const old = this.known.get(roman);
    if (old !== undefined) return old;
    const found = this.look(roman);
    if (this.known.size < MOST_KEPT) this.known.set(roman, found);
    return found;
  }

  private look(roman: string): Match[] {
    const { letter, child, word, parent, ahead, costs, touched } = this;
    const { single } = this.model;
    const { beam, behind, common, most } = this.tuning;
    const m = roman.length;
    this.start(roman);

    // A place in the tree stands for its letter not being written yet. Its own letter and the one before
    // are fixed by the place, so the lowest cost is all there is to keep.
    for (let c = child[0] as number; c < (child[1] as number); c++) {
      (costs[0] as Float32Array)[c] = 0;
      (touched[0] as number[]).push(c);
    }
    const found = new Map<number, number>();
    const buckets = new Uint32Array(Math.ceil(behind) + 2);
    let limit = Infinity;

    for (let j = 0; j <= m; j++) {
      const here = costs[j % WIDE] as Float32Array;
      const all = touched[j % WIDE] as number[];
      let round = all.slice();
      let low = Infinity;
      // A letter that is not written keeps us at the same point, so there can be more than one round.
      for (let turn = 0; round.length > 0 && turn < 6; turn++) {
        for (const n of round) low = Math.min(low, (here[n] as number) + (ahead[n] as number));
        let line = Math.min(low + behind, limit);
        if (round.length > beam) {
          buckets.fill(0);
          for (const n of round) {
            const b = Math.floor((here[n] as number) + (ahead[n] as number) - low);
            if (b < buckets.length) buckets[b] = (buckets[b] as number) + 1;
          }
          let b = 0;
          for (let sum = 0; b < buckets.length && sum < beam; b++) sum += buckets[b] as number;
          line = Math.min(line, low + b);
        }
        const again: number[] = [];
        for (const n of round) {
          const cost = here[n] as number;
          if (cost + (ahead[n] as number) > line) continue;
          const now = letter[n] as number;
          const before = letter[parent[n] as number] as number;
          const w = word[n] as number;
          if (w >= 0 && m - j <= LONGEST_PIECE) {
            const c = cost + this.costAt(this.table(before, now, 0) + j * WIDE + m - j);
            if (c < (found.get(w) ?? Infinity)) {
              found.set(w, c);
              limit = Math.min(limit, c + common * (single[w] as number) + behind);
            }
          }
          for (let c = child[n] as number; c < (child[n + 1] as number); c++) {
            const at = this.table(before, now, letter[c] as number) + j * WIDE;
            const rows = this.rows;
            const room = limit - (ahead[c] as number) - cost;
            for (let l = 0; l <= LONGEST_PIECE && j + l <= m; l++) {
              const step = rows[at + l] as number;
              if (step > room) continue;
              const sum = cost + step;
              const there = costs[(j + l) % WIDE] as Float32Array;
              const old = there[c] as number;
              if (sum >= old) continue;
              if (old === Infinity) (touched[(j + l) % WIDE] as number[]).push(c);
              there[c] = sum;
              if (l === 0) again.push(c);
            }
          }
        }
        round = again;
      }
      for (const n of all) here[n] = Infinity;
      all.length = 0;
    }
    this.finish();
    const score = (x: Match): number => x.cost + common * (single[x.word] as number);
    return [...found]
      .map(([w, cost]) => ({ word: w, cost }))
      .sort((x, y) => score(x) - score(y))
      .slice(0, most);
  }
}
