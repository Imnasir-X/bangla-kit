import type { BanglishModel, BanglishModelWord, BanglishReading } from "bangla-kit/banglish";
import { STEPS, wordCost, type Model } from "./model.js";
import { SpellingSearch } from "./search.js";

// Everything is a cost in the steps of the model file, and lower is better.
export const WEIGHTS = {
  /** How much the sentence counts against the spelling. */
  sentence: 0.49,
  /** For one point of the score that the core list gives. */
  core: 1.3 * STEPS,
  /** A core option that the spelling search did not find. */
  onlyCore: 1 * STEPS,
  /** How much the core list, which knows spoken Bangla, counts for every option. */
  agree: 0.8 * STEPS,
  /** The worst that the core list can say about an option. */
  worst: 1.4,
  /** A word that is in no list. */
  unseen: 2 * STEPS,
  /** How rare English words are in chat, on top of how rare they are in English. */
  mixing: 3 * STEPS,
  /** An English word. */
  english: 1.2 * STEPS,
  /** How much more a rare English word costs. */
  rarer: 0.2,
  /** Letters said one by one, as in ATM, without a vowel and with one. */
  letters: 0.5 * STEPS,
  lettersWithVowel: 4 * STEPS,
  /** An ending put on another word, when the whole is a word and when it is not. */
  ending: 1.2 * STEPS,
  newWithEnding: 3.5 * STEPS,
  /** A word of the short lists of chat forms and English words. */
  known: -2.9 * STEPS,
  /** How far behind the next word must be before we are sure. */
  sure: 20,
};
const UNKNOWN_WORD = 222;
const PATHS = 16;

const CLEAR_SPELLING = 5 * STEPS;
const OTHERS = 5;
const CACHE = 20_000;

const RARE_NAME = 160;
/** How rare the common English words are. */
const COMMON = 8 * STEPS;
/** A best spelling that costs more than this is worth trying again as a word with an ending. */
const POOR = 2.5 * STEPS;
const LETTERS =
  "এ বি সি ডি ই এফ জি এইচ আই জে কে এল এম এন ও পি কিউ আর এস টি ইউ ভি ডব্লিউ এক্স ওয়াই জেড".split(
    " ",
  );
/** Endings as people type them, and how they are written after a consonant and after a vowel. */
const ENDINGS = (
  "ta টা টা | ti টি টি | tar টার টার | tir টির টির | take টাকে টাকে | tay টায় টায় | te তে তে | ke কে কে | " +
  "er ের য়ের | r - র | e ে - | o ও ও | i ই ই | gulo গুলো গুলো | gula গুলা গুলা | guli গুলি গুলি | " +
  "gulor গুলোর গুলোর | ra রা রা | der দের দের"
)
  .split(" | ")
  .map((x) => {
    const [typed, consonant, vowel] = x.normalize("NFC").replace(/-/g, "").split(" ") as [
      string,
      string,
      string,
    ];
    // One letter at the end is mostly part of the word itself.
    return [typed, consonant, vowel, typed.length === 1 ? STEPS : 0] as const;
  });
const plainEnd = (s: string): string => s.replace(/([লতব])ো$/, "$1");

interface Option {
  text: string;
  /** Its number in the word list, or -1. */
  id: number;
  spelling: number;
  /** How rare it is at most. For a word that is not in the list, how rare it is. */
  rare: number;
  /** From the lists of English words and chat forms, so the core list has no say in it. */
  listed?: boolean;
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
    search = new SpellingSearch(model),
  ) {
    this.search = search;
    this.ids = new Map(model.words.map((w, i) => [w, i]));
    this.end = model.words.length + 1;
  }

  private option(text: string, spelling: number, rare = Infinity): Option {
    const id = this.ids.get(oneLetter(text)) ?? -1;
    return {
      text: text.normalize("NFC"),
      id,
      spelling,
      rare: id < 0 ? Math.min(rare, UNKNOWN_WORD) : rare,
    };
  }

  /** English words, letters said one by one, and words with an ending that the list does not have. */
  private more(roman: string, best: number, add: (o: Option) => void): void {
    const { english, words, single } = this.model;
    const w = this.weights;
    const stems = (r: string): Option[] => {
      const found = english.get(r);
      return (found?.ways ?? []).map(([id, cost]) => ({
        ...this.option(
          words[id] as string,
          w.english + cost + w.rarer * Math.max(0, (found?.rare ?? 0) - COMMON),
          w.mixing + (found?.rare ?? 0),
        ),
        listed: true,
      }));
    };
    stems(roman).forEach(add);

    if (roman.length > 1 && roman.length < 6) {
      const text = Array.from(roman, (c) => LETTERS[c.charCodeAt(0) - 97] ?? "").join("");
      const o = this.option(
        text,
        /[aeiou]/.test(roman) ? w.lettersWithVowel : w.letters,
        RARE_NAME,
      );
      if (o.id >= 0 || !/[aeiouy]/.test(roman)) add({ ...o, listed: true });
    }
    for (const [end, afterConsonant, afterVowel, extra] of ENDINGS) {
      if (!roman.endsWith(end) || roman.length - end.length < 3) continue;
      const stem = roman.slice(0, -end.length);
      const list = stems(stem);
      if (best > POOR)
        for (const { word, cost } of this.search.find(stem).slice(0, 4))
          list.push(this.option(words[word] as string, cost, single[word]));
      for (const o of list) {
        const ending = /[\u0995-\u09B9\u09CE]\u09BC?$/.test(o.text) ? afterConsonant : afterVowel;
        if (ending !== "")
          add({
            ...this.option(
              o.text + ending,
              o.spelling + w.ending + extra,
              o.rare + w.newWithEnding,
            ),
            listed: false,
          });
      }
    }
  }

  private options(word: BanglishModelWord): readonly Option[] {
    if (word.fixed !== undefined) return [this.option(word.fixed, 0)];
    const old = this.cache.get(word.roman);
    if (old !== undefined) return old;
    const w = this.weights;
    const all = new Map<string, Option>();
    const put = (o: Option): void => {
      const old = all.get(o.text);
      const listed = o.listed || old?.listed;
      all.set(o.text, {
        ...o,
        spelling: Math.min(o.spelling, old?.spelling ?? Infinity),
        rare: Math.min(o.rare, old?.rare ?? Infinity),
        listed,
      });
    };
    const add = (text: string, cost: number): void => put(this.option(text, cost));
    if (word.roman.length > 1 && word.options.length > 0)
      for (const { word: id, cost } of this.search.find(word.roman))
        add(this.model.words[id] as string, cost);
    for (const { word: text, score } of word.options) {
      const o = this.option(text, 0);
      const cost = score * w.core + (o.id < 0 ? w.unseen : 0);
      add(text, all.has(o.text) ? cost : cost + w.onlyCore);
    }
    if (word.known !== undefined) put({ ...this.option(word.known, w.known), listed: true });
    if (word.roman.length < 40)
      this.more(word.roman, Math.min(...[...all.values()].map((o) => o.spelling)), put);
    if (all.size === 0)
      all.set(word.roman, {
        text: word.roman,
        id: -1,
        spelling: UNKNOWN_WORD,
        rare: UNKNOWN_WORD,
      });
    const first = word.options[0]?.score ?? 0;
    // ছিল and ছিলো, করব and করবো are the same word (but এখন and এখনো are not). The list must not decide between them, the sentence does.
    const said = new Map<string, number>();
    for (const o of word.options) {
      const text = plainEnd(o.word.normalize("NFC"));
      said.set(text, Math.min(o.score - first, said.get(text) ?? Infinity));
    }
    const list = [...all.values()].map((o) => ({
      ...o,
      spelling:
        o.spelling +
        w.agree * (o.listed ? 0 : Math.min(w.worst, said.get(plainEnd(o.text)) ?? w.worst)),
    }));
    if (this.cache.size < CACHE) this.cache.set(word.roman, list);
    return list;
  }

  private after(a: number, b: number, c: number, rare = Infinity): number {
    return this.weights.sentence * (c < 0 ? rare : Math.min(rare, wordCost(this.model, a, b, c)));
  }

  choose(words: readonly BanglishModelWord[]): BanglishReading[] {
    const lists = words.map((w) => this.options(w));
    let paths: Path[] = [{ a: -1, b: this.end - 1, cost: 0, picked: -1, before: null }];
    for (const list of lists) {
      const next = new Map<number, Path>();
      for (const p of paths)
        list.forEach((o, picked) => {
          const cost = p.cost + o.spelling + this.after(p.a, p.b, o.id, o.rare);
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
      this.after(a, b, o.id, o.rare) +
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
