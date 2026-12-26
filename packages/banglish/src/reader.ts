import type { BanglishModel, BanglishModelWord, BanglishReading } from "bangla-kit/banglish";
import { STEPS, wordCost, type Model } from "./model.js";
import { SpellingSearch } from "./search.js";

// Everything is a cost in the steps of the model file, and lower is better.
export const WEIGHTS = {
  /** How much the sentence counts against the spelling. */
  sentence: 0.5,
  /** For one point of the score that the core list gives. */
  core: 1.3 * STEPS,
  /** A core option that the spelling search did not find. */
  onlyCore: 1 * STEPS,
  /** How much the core list, which knows spoken Bangla, counts for every option. */
  agree: 1 * STEPS,
  /** The worst that the core list can say about an option. */
  worst: 3,
  /** A word that is in no list. */
  unseen: 2 * STEPS,
  /** A word of the short lists of chat forms and English words. */
  known: -2 * STEPS,
  /** How far behind the next word must be before we are sure. */
  sure: 20,
};
const UNKNOWN_WORD = 222;
const PATHS = 16;

const CLEAR_SPELLING = 5 * STEPS;
const OTHERS = 5;
const CACHE = 20_000;

interface Option {
  text: string;
  /** Its number in the word list, or -1. */
  id: number;
  spelling: number;
}
interface Path {
  a: number;
  b: number;
  cost: number;
  picked: number;
  before: Path | null;
}

export class SentenceReader implements BanglishModel {
  private readonly search: SpellingSearch;
  private readonly ids: ReadonlyMap<string, number>;
  private readonly cache = new Map<string, readonly Option[]>();
  private readonly end: number;

  constructor(
    private readonly model: Model,
    private readonly weights: typeof WEIGHTS = WEIGHTS,
  ) {
    this.search = new SpellingSearch(model);
    this.ids = new Map(model.words.map((w, i) => [w, i]));
    this.end = model.words.length + 1;
  }

  private option(text: string, spelling: number): Option {
    return { text: text.normalize("NFC"), id: this.ids.get(oneLetter(text)) ?? -1, spelling };
  }

  private options(word: BanglishModelWord): readonly Option[] {
    if (word.fixed !== undefined) return [this.option(word.fixed, 0)];
    const old = this.cache.get(word.roman);
    if (old !== undefined) return old;
    const w = this.weights;
    const all = new Map<string, Option>();
    const add = (text: string, cost: number): void => {
      const o = this.option(text, cost);
      if (cost < (all.get(o.text)?.spelling ?? Infinity)) all.set(o.text, o);
    };
    if (word.roman.length > 1 && word.options.length > 0)
      for (const { word: id, cost } of this.search.find(word.roman))
        add(this.model.words[id] as string, cost);
    for (const { word: text, score } of word.options) {
      const o = this.option(text, 0);
      const cost = score * w.core + (o.id < 0 ? w.unseen : 0);
      add(text, all.has(o.text) ? cost : cost + w.onlyCore);
    }
    if (word.known !== undefined) add(word.known, w.known);
    if (all.size === 0) all.set(word.roman, { text: word.roman, id: -1, spelling: UNKNOWN_WORD });
    const first = word.options[0]?.score ?? 0;
    const said = new Map(word.options.map((o) => [o.word.normalize("NFC"), o.score - first]));
    const list = [...all.values()].map((o) => ({
      ...o,
      spelling:
        o.spelling +
        w.agree *
          (o.text === word.known?.normalize("NFC")
            ? 0
            : Math.min(w.worst, said.get(o.text) ?? w.worst)),
    }));
    if (this.cache.size < CACHE) this.cache.set(word.roman, list);
    return list;
  }

  private after(a: number, b: number, c: number): number {
    return this.weights.sentence * (c < 0 ? UNKNOWN_WORD : wordCost(this.model, a, b, c));
  }

  choose(words: readonly BanglishModelWord[]): BanglishReading[] {
    const lists = words.map((w) => this.options(w));
    let paths: Path[] = [{ a: -1, b: this.end - 1, cost: 0, picked: -1, before: null }];
    for (const list of lists) {
      const next = new Map<number, Path>();
      for (const p of paths)
        list.forEach((o, picked) => {
          const cost = p.cost + o.spelling + this.after(p.a, p.b, o.id);
          // Unknown words are all -1, so they are told apart by their place in the list.
          const key = (p.b + 1) * 2 ** 26 + (o.id < 0 ? 2 ** 25 + picked : o.id);
          if (cost < (next.get(key)?.cost ?? Infinity))
            next.set(key, { a: p.b, b: o.id, cost, picked, before: p });
        });
      paths = [...next.values()].sort((x, y) => x.cost - y.cost).slice(0, PATHS);
    }
    let best = paths[0] as Path;
    let low = Infinity;
    for (const p of paths) {
      const cost = p.cost + this.after(p.a, p.b, this.end);
      if (cost < low) [low, best] = [cost, p];
    }
    const picked: number[] = [];
    for (let p: Path | null = best; p?.before; p = p.before) picked.unshift(p.picked);
    return lists.map((list, i) => this.reading(lists, picked, i, words[i]?.fixed !== undefined));
  }

  /** How much worse the sentence gets with another word in this place decides how sure we are. */
  private reading(
    lists: readonly (readonly Option[])[],
    picked: readonly number[],
    i: number,
    fixed: boolean,
  ): BanglishReading {
    const list = lists[i] as readonly Option[];
    const best = list[picked[i] as number] as Option;
    if (fixed) return { output: best.text, sure: true, others: [] };
    const id = (at: number): number => {
      if (at === -1) return this.end - 1;
      if (at === lists.length) return this.end;
      return at < -1 ? -1 : ((lists[at] as readonly Option[])[picked[at] as number] as Option).id;
    };
    const [a, b, y] = [id(i - 2), id(i - 1), id(i + 1)];
    const z = i + 2 <= lists.length ? id(i + 2) : -2;
    const cost = (o: Option): number =>
      o.spelling +
      this.after(a, b, o.id) +
      this.after(b, o.id, y) +
      (z === -2 ? 0 : this.after(o.id, y, z));
    const base = cost(best);
    const others = list
      .filter((o) => o !== best)
      .map((o) => ({ o, behind: cost(o) - base }))
      .sort((p, q) => p.behind - q.behind);
    return {
      output: best.text,
      sure:
        best.id >= 0 &&
        best.spelling <= CLEAR_SPELLING &&
        (others[0]?.behind ?? Infinity) >= this.weights.sure,
      others: others.slice(0, OTHERS).map((x) => x.o.text),
    };
  }
}

/** ড়, ঢ় and য় as one code point each, as they are in the model. */
const oneLetter = (s: string): string =>
  s
    .normalize("NFC")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");
