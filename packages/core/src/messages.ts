import { toEnglishDigits } from "./digits.js";
import { normalizeBangla } from "./health.js";
import { soundDistance, soundKey, soundLimit } from "./sound.js";

export { soundKey } from "./sound.js";
export { readTable, writeWorkbook } from "./internal/sheet.js";
export type { SheetData } from "./internal/sheet.js";
export { TELCO_PACK } from "./packs/telco.js";

/**
 * The words and topics of one field, such as mobile service. The engine knows nothing about any
 * field, so a pack for a bank or a hospital is only data.
 */
export interface TopicPack {
  id: string;
  /**
   * Ideas, and the words for each, separated by commas. Write a word once in Bangla or English
   * letters, and other spellings are found by sound. "কাট*" matches any ending. The ideas NEG
   * (not), GOOD and BAD are special: "not good" is read as BAD.
   */
  words: Readonly<Record<string, string>>;
  topics: readonly Topic[];
}

export interface Topic {
  id: string;
  label: string;
  labelBn: string;
  /**
   * Ideas that must stand near each other: "NET SLOW|BAD -APP" is NET with SLOW or BAD, without APP
   * nearby. "/9" at the end allows 9 words between them. The default is 6.
   */
  rules: readonly string[];
}

export interface FoundTopic {
  id: string;
  /** The words that decided it, as written, so that a person can check. */
  because: string[];
}

export interface MessageReading {
  topics: FoundTopic[];
  /** Says something good, and no problem was found. */
  praise: boolean;
}

interface Phrase {
  idea: string;
  keys: string[];
}
interface Token {
  text: string;
  at: number;
  ideas: Set<string>;
}
interface Rule {
  topic: string;
  parts: string[][];
  without: string[];
  span: number;
}

export interface MessageReader {
  read(message: string): MessageReading;
}

const CACHE = 200_000;
/** Longer runs of letters are not words, and comparing them would take seconds. */
const LONGEST = 60;

/** Verbs with "not" written on the end: আসেনি, korini, asena. */
const JOINED_NOT = /(?:\u09C7|\u09BF|ই|\u09DF|\u09AF\u09BC)(?:নি|না|নাই)$|[eiy]n(?:a|i|ai)$/;

/** Make a reader for a pack. Make it once and use it for many messages. */
export function createMessageReader(pack: TopicPack): MessageReader {
  const phrases: Phrase[] = [];
  const exact = new Map<string, Set<string>>();
  const fuzzy: { key: string; idea: string }[] = [];
  const stems: { key: string; idea: string }[] = [];
  const put = (word: string, idea: string): void => {
    const set = exact.get(word) ?? new Set();
    exact.set(word, set.add(idea));
  };
  for (const [idea, list] of Object.entries(pack.words))
    for (const raw of list.split(",")) {
      const word = clean(raw.trim());
      const parts = word.split(/\s+/);
      if (parts.length > 1) phrases.push({ idea, keys: parts.map((p) => soundKey(p) || p) });
      else if (word.endsWith("*")) stems.push({ key: soundKey(word), idea });
      else {
        put(word, idea);
        if (soundKey(word).length > 1) fuzzy.push({ key: soundKey(word), idea });
      }
    }
  const rules = pack.topics.flatMap((t) =>
    t.rules.map((rule): Rule => {
      const words = rule.split(/\s+/);
      const span = words.find((w) => w.startsWith("/"));
      const parts = words.filter((w) => !/^[-/]/.test(w)).map((w) => w.split("|"));
      const without = words.filter((w) => w.startsWith("-")).map((w) => w.slice(1));
      for (const idea of [...parts.flat(), ...without])
        if (!(idea in pack.words)) throw new RangeError(`Unknown idea "${idea}" in "${rule}"`);
      return { topic: t.id, parts, without, span: span ? Number(span.slice(1)) : 6 };
    }),
  );

  // Which phrase words a word can stand for. The same words come back in every message, so each is
  // compared once.
  const partKeys = [...new Set(phrases.flatMap((p) => p.keys))];
  const starts = new Map<string, Phrase[]>();
  for (const p of phrases) {
    const first = p.keys[0] as string;
    starts.set(first, [...(starts.get(first) ?? []), p]);
  }
  const partCache = new Map<string, ReadonlySet<string>>();
  const partsOf = (word: string): ReadonlySet<string> => {
    if (word.length > LONGEST) return new Set();
    const old = partCache.get(word);
    if (old) return old;
    const key = soundKey(word) || word;
    const parts = new Set(partKeys.filter((k) => soundDistance(key, k) <= soundLimit(k) / 2));
    if (partCache.size < CACHE) partCache.set(word, parts);
    return parts;
  };

  const known = new Map<string, readonly string[]>();
  const ideasOf = (word: string): readonly string[] => {
    if (word.length > LONGEST) return [];
    const old = known.get(word);
    if (old) return old;
    let found = [...(exact.get(word) ?? [])];
    if (/^\d+$/.test(word)) return found;
    if (found.length === 0) {
      const key = soundKey(word);
      const forms = [key];
      // অ্যাপের, networke, simta: the word with an ending.
      const bare = /^(.{3,}?)(?:er|r|te|ta|ti|ke|gulo|e|i|o)$/.exec(key)?.[1];
      if (bare) forms.push(bare);
      let best = Infinity;
      for (const [n, form] of forms.entries())
        for (const w of fuzzy) {
          if (w.key[0] !== form[0] && soundLimit(w.key) < 1) continue;
          const d = soundDistance(form, w.key) + n * 0.1;
          if (d > soundLimit(w.key) || d > best) continue;
          if (d < best) found = [];
          best = d;
          if (!found.includes(w.idea)) found.push(w.idea);
        }
      if (found.length === 0) for (const s of stems) if (key.startsWith(s.key)) found.push(s.idea);
    }
    if (known.size < CACHE) known.set(word, found);
    return found;
  };

  const tokenize = (message: string): Token[] => {
    const tokens: Token[] = [];
    let at = 0;
    for (const m of clean(message).matchAll(
      /\d+g(?![a-z])|\d+|[a-z]+|[\u0980-\u09E3\u09F0-\u09FF]+|[.!?।\n]+|,/g,
    )) {
      const text = m[0];
      if (/^[.!?।\n]/.test(text)) at += 3;
      else if (text === ",") at += 1;
      else {
        const ideas = new Set(ideasOf(text));
        if (ideas.size === 0 && text.length >= 5 && JOINED_NOT.test(text)) {
          for (const i of ideasOf(text.replace(JOINED_NOT, (m) => m[0] as string))) ideas.add(i);
          ideas.add("NEG");
        }
        tokens.push({ text, at: at++, ideas });
      }
    }
    return tokens;
  };

  return {
    read(message) {
      if (typeof message !== "string") throw new TypeError("read expects a string");
      const tokens = tokenize(message);
      const parts = tokens.map((t) =>
        // A number has no sound: "1 bar" needs the same 1.
        /^\d+$/.test(t.text) ? new Set(partKeys.filter((k) => k === t.text)) : partsOf(t.text),
      );
      for (const [i, own] of parts.entries())
        for (const start of own)
          for (const p of starts.get(start) ?? [])
            if (p.keys.every((k, j) => parts[i + j]?.has(k)))
              p.keys.forEach((_, j) => {
                const { ideas } = tokens[i + j] as Token;
                ideas.clear();
                ideas.add(p.idea);
              });
      // "not good" is bad, and "no problem" is not a problem.
      for (const [i, t] of tokens.entries()) {
        const side = [tokens[i + 1], tokens[i - 1]].find((x) => x?.ideas.has("NEG"));
        if (!side) continue;
        if (t.ideas.delete("GOOD")) t.ideas.add("BAD");
        else if (t.ideas.delete("BAD")) side.ideas.delete("NEG");
      }
      const topics = new Map<string, string[]>();
      for (const r of rules) {
        if (topics.has(r.topic)) continue;
        const hit = match(tokens, r);
        if (hit) topics.set(r.topic, hit);
      }
      return {
        topics: [...topics].map(([id, because]) => ({ id, because })),
        praise: topics.size === 0 && tokens.some((t) => t.ideas.has("GOOD")),
      };
    },
  };
}

/**
 * Teach a pack new words: { "slow-data": ["ping"] }. A message with one of these words counts for
 * that topic.
 */
export function extendPack(
  pack: TopicPack,
  words: Readonly<Record<string, readonly string[]>>,
): TopicPack {
  const own = (id: string): string => `OWN_${id}`;
  const extra = Object.entries(words).filter(([, list]) => list.length > 0);
  for (const [id] of extra)
    if (!pack.topics.some((t) => t.id === id)) throw new RangeError(`Unknown topic "${id}"`);
  return {
    ...pack,
    words: {
      ...pack.words,
      ...Object.fromEntries(extra.map(([id, list]) => [own(id), list.join(",")])),
    },
    topics: pack.topics.map((t) =>
      extra.some(([id]) => id === t.id) ? { ...t, rules: [...t.rules, own(t.id)] } : t,
    ),
  };
}

/** Hide phone, account and card numbers, so that a report can be shown to other people. */
export const hideNumbers = (text: string): string =>
  text.replace(/\+?[\d০-৯](?:[\s().\-\u2010-\u2015]{0,3}[\d০-৯]){6,}/g, "•••••••");

export interface TopicSummary {
  id: string;
  label: string;
  labelBn: string;
  count: number;
  /** Part of all messages, as a percentage with one decimal. */
  percent: string;
  /** Up to three different messages, with long numbers hidden. */
  examples: string[];
}

export interface MessagesReport {
  /** One for each message, in order. */
  readings: MessageReading[];
  counts: {
    total: number;
    /** Messages with at least one problem. */
    problem: number;
    praise: number;
    /** No problem and no praise was found: a question, a greeting, or words the pack lacks. */
    unread: number;
    empty: number;
  };
  /** The most common first. A message can count for two topics. */
  topics: TopicSummary[];
  /** Messages nothing was found in, with long numbers hidden. Read some of these yourself. */
  unread: string[];
  /** The most common words in them, which may be worth adding with extendPack. */
  unreadWords: { word: string; count: number }[];
}

/** Read a list of messages and count what they are about. */
export function readMessages(messages: readonly string[], pack: TopicPack): MessagesReport {
  const reader = createMessageReader(pack);
  const counts = { total: messages.length, problem: 0, praise: 0, unread: 0, empty: 0 };
  const byTopic = new Map(
    pack.topics.map((t) => [t.id, { count: 0, examples: new Map<string, string>() }]),
  );
  const unread: string[] = [];
  const words = new Map<string, { word: string; count: number }>();
  const readings = messages.map((message) => {
    const reading = reader.read(message);
    if (message.trim() === "") counts.empty++;
    else if (reading.topics.length > 0) counts.problem++;
    else if (reading.praise) counts.praise++;
    else {
      counts.unread++;
      unread.push(hideNumbers(message));
      const seen = new Set<string>();
      for (const word of clean(message).match(/[a-z]{3,}|[\u0980-\u09E3\u09F0-\u09FF]{3,}/g) ??
        []) {
        const key = keyOf(word);
        if (seen.has(key)) continue;
        seen.add(key);
        const old = words.get(key);
        if (old) old.count++;
        else words.set(key, { word, count: 1 });
      }
    }
    for (const { id } of reading.topics) {
      const t = byTopic.get(id) as { count: number; examples: Map<string, string> };
      t.count++;
      if (t.examples.size < 3) {
        const text = hideNumbers(message.trim());
        t.examples.set(clean(text), text);
      }
    }
    return reading;
  });
  return {
    readings,
    counts,
    topics: pack.topics
      .map(({ id, label, labelBn }) => {
        const t = byTopic.get(id) as { count: number; examples: Map<string, string> };
        const percent = ((100 * t.count) / Math.max(1, messages.length)).toFixed(1);
        return { id, label, labelBn, count: t.count, percent, examples: [...t.examples.values()] };
      })
      .sort((a, b) => b.count - a.count),
    unread,
    unreadWords: [...words.values()]
      .filter((w) => w.count > 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, 30),
  };
}

/** Remembers answers for words, which come back in message after message. */
function remember(work: (word: string) => string): (word: string) => string {
  const known = new Map<string, string>();
  return (word) => {
    let out = known.get(word);
    if (out === undefined) {
      out = work(word);
      if (known.size < CACHE) known.set(word, out);
    }
    return out;
  };
}

const repair = remember((word) => normalizeBangla(word).replace(/[\u200B-\u200D]/g, ""));
const keyOf = remember(soundKey);

const clean = (s: string): string =>
  toEnglishDigits(s.replace(/[\u0980-\u09FF\u200B-\u200D]+/g, repair))
    .toLowerCase()
    .replace(/(?<=[a-z])['’](?=[a-z])/g, "");

/** The words that meet the rule in the smallest space, or null. */
function match(tokens: readonly Token[], rule: Rule): string[] | null {
  let best: { width: number; words: Token[] } | null = null;
  for (const first of tokens) {
    if (!rule.parts[0]?.some((i) => first.ideas.has(i))) continue;
    const words = [first];
    for (const part of rule.parts.slice(1)) {
      const near = tokens
        .filter((t) => !words.includes(t) && part.some((i) => t.ideas.has(i)))
        .sort((a, b) => Math.abs(a.at - first.at) - Math.abs(b.at - first.at))[0];
      if (near) words.push(near);
    }
    if (words.length < rule.parts.length) continue;
    const at = words.map((t) => t.at);
    const [from, to] = [Math.min(...at), Math.max(...at)];
    if (to - from > rule.span) continue;
    if (
      tokens.some(
        (t) => t.at >= from - 2 && t.at <= to + 2 && rule.without.some((i) => t.ideas.has(i)),
      )
    )
      continue;
    if (!best || to - from < best.width) best = { width: to - from, words };
  }
  return best && best.words.sort((a, b) => a.at - b.at).map((t) => t.text);
}
