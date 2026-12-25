import { GLIDE, HIDDEN, PAIRS, SPELLINGS, YA_AA, ENDINGS } from "../packs/banglish.js";

// Finds the Bangla word that a Banglish spelling most likely stands for. Every word of the list is a
// path in a tree. Walking down a path, a row holds the lowest cost of writing the letters so far with
// the first 0, 1, 2 ... letters of the Banglish word. A branch is left as soon as it cannot win.

const HASANTA = "\u09CD";
const NEVER = 1e9;
/** Longest Banglish word that is read. */
export const LONGEST = 40;

const COMMON = 0.35; // how much being a common word counts against a better spelling
const SKIP_ROMAN = 4; // a Banglish letter that stands for nothing
const SKIP_BANGLA = 4; // a Bangla letter that was not written
const DOUBLED = 0.5;
const LONE_H = 1.2;
const MISSING = 3.5; // a letter still to come that a branch does not have
const LIMITS = [4, 7.5, 11]; // tried in turn, because most words are found under the first
const MARGIN = 2.2; // options further behind the best one are not kept
const ENDING = 1.8;
const NEW_WORD = 5.5; // for a word that is not in the list
const KEEP = 6;
const LONGEST_ENDING = 7;

/** ড়, ঢ় and য় as one code point each, which Unicode's normal forms take apart. */
export const oneLetter = (s: string): string =>
  s
    .normalize("NFC")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");

interface Option {
  codes: readonly number[];
  text: string;
  cost: number;
  /** Also repeats the letter before. */
  again: boolean;
}
type Options = readonly Option[];

function options(text: string): Options {
  return text
    .trim()
    .split(/\s+/)
    .map((part) => {
      const at = part.lastIndexOf(":");
      const again = part.startsWith("*");
      const letters = part.slice(again ? 1 : 0, at);
      return {
        codes: Array.from(letters, (c) => c.charCodeAt(0)),
        text: letters,
        cost: Number(part.slice(at + 1)),
        again,
      };
    });
}
const optionTable = (text: string): Map<string, Options> =>
  new Map(
    oneLetter(text)
      .trim()
      .split("\n")
      .map((line) => {
        const [letter = "", ...rest] = line.trim().split(/\s+/);
        return [letter, options(rest.join(" "))];
      }),
  );

const ALL_ENDINGS = ENDINGS.map(oneLetter);
const LETTERS = optionTable(SPELLINGS);
const JOINED = optionTable(PAIRS);
const INSIDE = options(HIDDEN.inside);
const END = options(HIDDEN.end);
const END_OF_PAIR = options(HIDDEN.endOfPair);
const YA = options(YA_AA);
const GLIDES = options(GLIDE);
const SILENT = options(":0");

const isConsonant = (c: string): boolean =>
  (c >= "\u0995" && c <= "\u09B9") || c === "\u09DC" || c === "\u09DD" || c === "\u09DF";
const isSign = (c: string): boolean => c >= "\u09BE" && c <= "\u09CC";
const pairOptions = (a: string, b: string): Options | undefined =>
  JOINED.get(`${a}+${b}`) ?? JOINED.get(`+${b}`);

const stepCache = new Map<string, readonly Options[]>();
/** What can be written for `c` when it comes after `a` and `b`: one or two rounds of options. */
function steps(a: string, b: string, c: string): readonly Options[] {
  const id = `${b === HASANTA ? a : ""}${b}|${c}`;
  let out = stepCache.get(id);
  if (out === undefined) {
    const own = LETTERS.get(c) ?? SILENT;
    if (c === HASANTA) out = [];
    else if (c === "\u09DF" && (b === "ও" || b === "\u09DF")) out = [GLIDES];
    else if (b === HASANTA && isConsonant(c)) {
      const twin = c === a ? [...own, ...options(":.5")] : own;
      out = [pairOptions(a, c) ?? twin];
    } else out = isConsonant(b) && !isSign(c) ? [INSIDE, own] : [own];
    stepCache.set(id, out);
  }
  return out;
}
const endOptions = (a: string, b: string): Options | null =>
  !isConsonant(b) ? null : a === HASANTA || b === "হ" ? END_OF_PAIR : END;

const TRACKED = "kcqgjztdnpfbvmrlsx";
const bit = (letter: string): number => {
  const i = TRACKED.indexOf(letter);
  return i < 0 ? 0 : 1 << i;
};
const bits = (opts: Options | undefined): number =>
  (opts ?? []).reduce((all, o) => [...o.text].reduce((m, l) => m | bit(l), all), 0);
/** Which English consonants a Bangla letter can be written with. */
function lettersOf(c: string): number {
  let all = bits(LETTERS.get(c));
  for (const [pair, opts] of JOINED) if (pair.endsWith(`+${c}`)) all |= bits(opts);
  return all;
}

export interface Found {
  word: string;
  score: number;
  how: "list" | "ending" | "letters";
}

const num = (a: ArrayLike<number>, i: number): number => a[i] as number;

export class BanglishSearch {
  private readonly letter: string[] = [""];
  private readonly children: number[][] = [[]];
  private readonly wordAt: number[] = [-1];
  private readonly best: number[] = [0];
  private readonly below: number[] = [0];
  private readonly rounds: (readonly Options[])[] = [[]];
  private readonly known = new Map<string, number>();
  private patterns: { three: Map<string, number>; two: Map<string, number> } | null = null;

  /** `ranks` says how common each word is: 0 for the most common word, and higher for rare ones. */
  constructor(
    private readonly words: readonly string[],
    private readonly ranks: readonly number[],
  ) {
    // The words are in order, so each one shares its first letters with the path of the one before.
    const path = [0];
    let before = "";
    words.forEach((word, w) => {
      let same = 0;
      while (same < word.length && same < before.length && word[same] === before[same]) same++;
      path.length = same + 1;
      for (let i = same; i < word.length; i++) {
        const node = this.letter.length;
        const c = word[i] as string;
        this.letter.push(c);
        this.children.push([]);
        this.wordAt.push(-1);
        this.best.push(NEVER);
        this.below.push(0);
        this.rounds.push(steps(word[i - 2] ?? "", word[i - 1] ?? "", c));
        (this.children[path[i] as number] as number[]).push(node);
        path.push(node);
      }
      this.wordAt[path[word.length] as number] = w;
      before = word;
    });
    const own = new Map<string, number>();
    for (let node = this.letter.length - 1; node >= 0; node--) {
      const w = num(this.wordAt, node);
      let best = w < 0 ? NEVER : (ranks[w] as number);
      let mask = 0;
      const kids = this.children[node] as number[];
      for (const kid of kids) {
        best = Math.min(best, num(this.best, kid));
        const c = this.letter[kid] as string;
        if (!own.has(c)) own.set(c, lettersOf(c));
        mask |= num(this.below, kid) | (own.get(c) as number);
      }
      kids.sort((a, b) => num(this.best, a) - num(this.best, b));
      this.best[node] = best;
      this.below[node] = mask;
    }
  }

  /** The most likely words for a Banglish word of small letters a to z, best first. */
  find(roman: string): Found[] {
    const n = roman.length;
    const codes = Array.from(roman, (c) => c.charCodeAt(0));
    const toCome = new Int32Array(n + 1);
    for (let i = n - 1; i >= 0; i--) toCome[i] = num(toCome, i + 1) | bit(roman[i] as string);
    const rows: Float64Array[] = [];
    const row = (i: number): Float64Array => (rows[i] ??= new Float64Array(n + 1));
    const spare = Array.from({ length: 6 }, () => new Float64Array(n + 1)) as [
      Float64Array,
      Float64Array,
      Float64Array,
      Float64Array,
      Float64Array,
      Float64Array,
    ];

    const found = new Map<string, Found>();
    let limit = NEVER;
    const add = (word: string, score: number, how: Found["how"]): void => {
      if (score >= limit || (found.get(word)?.score ?? NEVER) <= score) return;
      found.set(word, { word, score, how });
      const scores = [...found.values()].map((f) => f.score).sort((a, b) => a - b);
      limit = Math.min(limit, (scores[0] as number) + MARGIN, scores[KEEP - 1] ?? NEVER);
    };

    /** Read one round of options from row `a` into row `b`. Gives the lowest cost in `b`. */
    const round = (a: Float64Array, b: Float64Array, opts: Options, cap: number): number => {
      b.fill(NEVER);
      for (let p = 0; p <= n; p++) {
        const base = num(a, p);
        if (base >= cap) continue;
        for (const o of opts) {
          const cost = base + o.cost;
          if (cost >= cap) continue;
          let q = p;
          if (o.again) {
            if (p === 0 || codes[p] !== codes[p - 1]) continue;
            q++;
          }
          let k = 0;
          while (k < o.codes.length && o.codes[k] === codes[q + k]) k++;
          if (k === o.codes.length && cost < num(b, q + k)) b[q + k] = cost;
        }
        if (base + SKIP_BANGLA < num(b, p)) b[p] = base + SKIP_BANGLA;
      }
      let lowest = num(b, 0);
      for (let p = 0; p < n; p++) {
        const twin = p > 0 && codes[p] === codes[p - 1];
        const cost = num(b, p) + (twin ? DOUBLED : roman[p] === "h" ? LONE_H : SKIP_ROMAN);
        if (cost < num(b, p + 1)) b[p + 1] = cost;
        lowest = Math.min(lowest, num(b, p + 1));
      }
      return lowest;
    };
    const step = (
      a: Float64Array,
      b: Float64Array,
      list: readonly Options[],
      cap: number,
    ): number => {
      const [first, second] = list;
      if (first === undefined) {
        b.set(a);
        return Math.min(...a);
      }
      if (second === undefined) return round(a, b, first, cap);
      round(a, spare[0], first, cap);
      return round(spare[0], b, second, cap);
    };
    /** The lowest cost of a row, counting the letters to come that the branch does not have. */
    const ahead = (a: Float64Array, mask: number): number => {
      let lowest = NEVER;
      for (let p = 0; p <= n; p++) {
        let cost = num(a, p);
        for (let left = num(toCome, p) & ~mask; left !== 0 && cost < lowest; left &= left - 1)
          cost += MISSING;
        lowest = Math.min(lowest, cost);
      }
      return lowest;
    };
    const finish = (a: Float64Array, x: string, y: string, cap: number): number => {
      const end = endOptions(x, y);
      if (end === null) return num(a, n);
      round(a, spare[5], end, cap);
      return num(spare[5], n);
    };

    const withEndings = (from: Float64Array, w: number, x: string, y: string): void => {
      const base = num(this.ranks, w) * COMMON + ENDING;
      let near = NEVER;
      for (let p = Math.max(0, n - LONGEST_ENDING); p <= n; p++)
        near = Math.min(near, num(from, p));
      if (near + base >= limit) return;
      const closed = isConsonant(y);
      for (const ending of ALL_ENDINGS) {
        const first = ending[0] as string;
        // ের and ে go on a consonant, র and য় on a vowel.
        if (isSign(first) ? !closed : closed && (first === "\u09DF" || /^র(?!া|ে)/.test(ending)))
          continue;
        let a: Float64Array = from;
        let [p, q] = [x, y];
        let lowest = 0;
        for (let i = 0; i < ending.length && lowest + base < limit; i++) {
          const b = i % 2 === 0 ? spare[1] : spare[2];
          const c = ending[i] as string;
          lowest = step(a, b, steps(p, q, c), limit - base);
          a = b;
          [p, q] = [q, c];
        }
        if (lowest + base < limit)
          add(
            (this.words[w] as string) + ending,
            finish(a, p, q, limit) + base + ending.length * 0.1,
            "ending",
          );
      }
    };

    const walk = (node: number, depth: number, x: string, y: string): void => {
      for (const kid of this.children[node] as number[]) {
        const common = num(this.best, kid) * COMMON;
        if (common >= limit) break;
        const c = this.letter[kid] as string;
        const here = row(depth + 1);
        const cap = limit - common;
        let lowest = step(row(depth), here, this.rounds[kid] as readonly Options[], cap);
        if (c === "া" && y === "য" && x === HASANTA) {
          // ্যা is read as one sound, from before the য.
          lowest = Math.min(lowest, round(row(depth - 1), spare[4], YA, cap));
          for (let p = 0; p <= n; p++) here[p] = Math.min(num(here, p), num(spare[4], p));
        }
        if (lowest >= cap) continue;
        const w = num(this.wordAt, kid);
        if (w >= 0) {
          const rank = num(this.ranks, w);
          add(
            this.words[w] as string,
            finish(here, y, c, limit - rank * COMMON) + rank * COMMON,
            "list",
          );
          if (depth > 0 && rank < 11 && lowest + rank * COMMON + ENDING < limit)
            withEndings(here, w, y, c);
        }
        if (ahead(here, num(this.below, kid)) + common < limit) walk(kid, depth + 1, y, c);
      }
    };
    row(0).fill(NEVER)[0] = 0;
    const lowestScore = (): number => Math.min(NEVER, ...[...found.values()].map((f) => f.score));
    let made: { word: string; score: number } | null | undefined = n < 2 ? null : undefined;
    for (const next of LIMITS) {
      limit = next;
      walk(0, 0, "", "");
      if (next > NEW_WORD && lowestScore() > NEW_WORD) {
        if (made === undefined) made = this.spell(roman);
        if (made !== null) add(made.word, NEW_WORD + made.score, "letters");
      }
      const lead = lowestScore();
      if (lead === NEVER) continue;
      // Look once more, wide enough to see every word that is close to the best one.
      if (lead + MARGIN > next) {
        limit = lead + MARGIN;
        walk(0, 0, "", "");
        if (made) add(made.word, NEW_WORD + made.score, "letters");
      }
      break;
    }
    return [...found.values()].sort((a, b) => a.score - b.score).slice(0, KEEP);
  }

  /** How unusual it is for `c` to come after `a` and `b`, learned from the words of the list. */
  private unusual(a: string, b: string, c: string): number {
    const id = a + b + c;
    const old = this.known.get(id);
    if (old !== undefined) return old;
    if (this.patterns === null) {
      const three = new Map<string, number>();
      const two = new Map<string, number>();
      const count = (m: Map<string, number>, k: string): void => void m.set(k, (m.get(k) ?? 0) + 1);
      for (const word of this.words) {
        const w = `^^${word}$`;
        for (let i = 2; i < w.length; i++) {
          count(three, w.slice(i - 2, i + 1));
          count(two, w.slice(i - 2, i));
          count(three, `~${w.slice(i - 1, i + 1)}`);
          count(two, `~${w[i - 1] as string}`);
        }
      }
      this.patterns = { three, two };
    }
    const { three, two } = this.patterns;
    const loose = ((three.get(`~${b}${c}`) ?? 0) + 0.01) / ((two.get(`~${b}`) ?? 0) + 1);
    const seen = two.get(a + b) ?? 0;
    const cost = 0.55 * -Math.log(((three.get(id) ?? 0) + 4 * loose) / (seen + 4));
    this.known.set(id, cost);
    return cost;
  }

  /** Write a word that is not in the list, letter by letter, in the way Bangla words are built. */
  private spell(roman: string): { word: string; score: number } | null {
    interface State {
      word: string;
      a: string;
      b: string;
      /** Cost with how usual the letters are, and without it. */
      total: number;
      plain: number;
    }
    const n = roman.length;
    const at = Array.from({ length: n + 1 }, () => new Map<string, State>());
    const put = (p: number, s: State): void => {
      const m = at[p] as Map<string, State>;
      if ((m.get(s.a + s.b)?.total ?? NEVER) > s.total) m.set(s.a + s.b, s);
    };
    put(0, { word: "", a: "^", b: "^", total: 0, plain: 0 });
    let best: State | null = null;
    const done = (s: State, cost: number): void => {
      const total = s.total + cost + this.unusual(s.a, s.b, "$");
      if (best === null || total < best.total) best = { ...s, total, plain: s.plain + cost };
    };
    for (let p = 0; p <= n; p++) {
      const states = [...(at[p] as Map<string, State>).values()]
        .sort((x, y) => x.total - y.total)
        .slice(0, 24);
      for (const s of states) {
        const { a, b } = s;
        const closed = isConsonant(b);
        const end = endOptions(a, b);
        if (p === n) {
          done(s, end?.find((o) => o.text === "")?.cost ?? 0);
          continue;
        }
        if (p === n - 1 && closed && roman[p] === "o") done(s, 0.3);
        const next = (o: Option, from: number, c: string, extra: number, unusual: number): void => {
          const text = o.again ? roman[p - 1] + o.text : o.text;
          if (text === "" || !roman.startsWith(text, from)) return;
          const cost = extra + o.cost;
          const to = from + text.length;
          const made = {
            word: s.word + c,
            a: c.length > 1 ? HASANTA : b,
            b: c[c.length - 1] as string,
            total: s.total + cost + unusual,
            plain: s.plain + cost,
          };
          put(to, made);
          if (text.length === 1 && roman[to] === text)
            put(to + 1, { ...made, total: made.total + DOUBLED, plain: made.plain + DOUBLED });
        };
        for (const [c, own] of LETTERS) {
          const unusual = this.unusual(a, b, c);
          if (unusual <= 6) {
            const opts = c === "\u09DF" && b === "ও" ? GLIDES : own;
            if (isSign(c)) {
              if (closed) for (const o of opts) next(o, p, c, 0, unusual);
            } else
              for (const hidden of closed ? INSIDE : SILENT)
                if (roman.startsWith(hidden.text, p))
                  for (const o of opts) next(o, p + hidden.text.length, c, hidden.cost, unusual);
          }
          if (closed && isConsonant(c)) {
            const joined = this.unusual(a, b, HASANTA) + this.unusual(b, HASANTA, c);
            if (joined <= 8)
              for (const o of pairOptions(b, c) ?? own) next(o, p, HASANTA + c, 0, joined);
          }
        }
      }
    }
    const last = best as State | null;
    return last && { word: last.word, score: last.plain + (last.total - last.plain) / n };
  }
}
