// What a doubtful number may have been. This only fills the buttons of a question that is asked anyway:
// নৈশ ও ত্রিশ was read as 30, and all of its sounds together are নয়শো ত্রিশ, 930. Nothing here is ever sure.

import { WORDS_0_99 } from "../data.js";
import { soundsFrom, soundsOf } from "./hearing.js";

type Step = "small" | "hundred" | "thousand" | "lakh" | "half" | "quarter" | "less" | "mixed";
interface Word {
  sounds: string;
  step: Step;
  value: number;
}
const word = (text: string, step: Step, value: number): Word => ({
  sounds: soundsOf(text),
  step,
  value,
});
const WORDS: readonly Word[] = [
  ...WORDS_0_99.slice(1).map((w, i) => word(w, "small", i + 1)),
  // The way most people outside of Dhaka say them.
  word("চাইর", "small", 4),
  word("আডারো", "small", 18),
  word("কুড়ি", "small", 20),
  word("তিরিশ", "small", 30),
  word("ষাইট", "small", 60),
  word("সত্তইর", "small", 70),
  word("শো", "hundred", 100),
  word("শ", "hundred", 100),
  // ছয়শোর, as a speech model writes it: ছুঁই সুর.
  word("শোর", "hundred", 100),
  word("হাজার", "thousand", 1000),
  word("লাখ", "lakh", 100_000),
  word("সাড়ে", "half", 0.5),
  word("সোয়া", "quarter", 0.25),
  word("পৌনে", "less", -0.25),
  word("দেড়", "mixed", 1.5),
  word("আড়াই", "mixed", 2.5),
];

/** A number up to 99 crore as people say it, in sounds: 1200 is বারোশো. */
export function spokenSounds(value: number): string {
  const small = (n: number): string => (n ? soundsOf(WORDS_0_99[n] as string) : "");
  const n = Math.trunc(value);
  if (!(n < 1e10)) return ""; // a row of digits, and no amount
  if (n >= 100_000)
    return `${spokenSounds(Math.floor(n / 100_000))}${soundsOf("লাখ")}${n % 100_000 ? spokenSounds(n % 100_000) : ""}`;
  if (n >= 1000 && (n >= 2000 || n % 1000 < 100))
    return `${small(Math.floor(n / 1000))}${soundsOf("হাজার")}${n % 1000 ? spokenSounds(n % 1000) : ""}`;
  return n >= 100 ? `${small(Math.floor(n / 100))}${soundsOf("শো")}${small(n % 100)}` : small(n);
}

/** Where a reading stands: what may still follow. */
interface Path {
  cost: number;
  /** Closed by হাজার or লাখ. */
  total: number;
  now: number;
  part: number;
  /** 0 nothing yet, 1 after সাড়ে, 2 after a small number, 3 after শো, 4 after what comes last, 5 after a scale */
  at: 0 | 1 | 2 | 3 | 4 | 5;
  last: number;
  /** It began with হাজার. */
  bare: boolean;
}

/** Add one word to a reading. Null when nobody says it in that order. */
function step(p: Path, w: Word, cost: number): Path | null {
  const c = p.cost + cost;
  switch (w.step) {
    case "half":
    case "quarter":
    case "less":
      return p.at === 0 ? { ...p, cost: c, part: w.value, at: 1 } : null;
    case "mixed":
      // হাজার দেড়েক is about 1,500.
      if (p.bare) return { ...p, cost: c, total: w.value * p.last, at: 4, bare: false };
      return p.at === 0 ? { ...p, cost: c, now: w.value, at: 2 } : null;
    case "small":
      if (p.at === 0 || p.at === 5) return { ...p, cost: c, now: w.value, at: 2 };
      if (p.at === 1) return { ...p, cost: c, now: w.value + p.part, at: 2 };
      return p.at === 3 ? { ...p, cost: c, now: p.now + w.value, at: 4 } : null;
    case "hundred":
      // সোয়াশো is 125.
      if (p.at === 1 && p.part === 0.25) return { ...p, cost: c, now: 125, at: 4 };
      // সাতশো, and বারোশো only when no হাজার came before it.
      if (p.at !== 2 || p.now > (p.last || p.now % 1 ? 9.9 : 99)) return null;
      return { ...p, cost: c, now: p.now * 100, at: 3 };
    default: {
      const quarter = p.at === 1 && p.part === 0.25;
      if ((p.at !== 2 && p.at !== 0 && !quarter) || (p.last && w.value >= p.last)) return null;
      const now = p.at === 0 ? 1 : quarter ? 1.25 : p.now;
      return {
        cost: c + (p.at === 0 ? 0.3 : 0),
        total: p.total + now * w.value,
        now: 0,
        part: 0,
        at: 5,
        last: w.value,
        bare: p.at === 0,
      };
    }
  }
}

export interface Guess {
  value: number;
  cost: number;
}

/** How far off a word may sound, for each of its sounds. */
const BEND = 0.3;
const KEEP = 40;
/** Leaving out a sound of a word beside the number. */
const NEXT = 0.05;

/**
 * The numbers that sound most like `heard`, nearest first.
 * `bounds` are the places where a written word starts or ends. `core` is the part that was read as a number: leaving
 * out a sound of it costs more than one of the words around it.
 */
export function guessNumbers(
  heard: string,
  bounds: readonly number[],
  most = 2,
  core: readonly [number, number] = [0, heard.length],
): Guess[] {
  const before = (i: number): number =>
    Math.min(i, core[0]) * NEXT + Math.max(0, i - core[0]) * 0.2;
  const after = (i: number): number =>
    Math.max(0, core[1] - i) * 0.2 + (heard.length - Math.max(i, core[1])) * NEXT;
  const starts = new Set(bounds);
  const at: Path[][] = Array.from({ length: heard.length + 1 }, () => []);
  for (const b of bounds)
    if (b < heard.length)
      (at[b] as Path[]).push({
        cost: before(b),
        total: 0,
        now: 0,
        part: 0,
        at: 0,
        last: 0,
        bare: false,
      });
  const best = new Map<number, number>();
  const end = (value: number, cost: number): void => {
    if (cost <= most && value > 0 && Number.isInteger(value * 4))
      best.set(value, Math.min(best.get(value) ?? Infinity, cost));
  };
  for (let i = 0; i <= heard.length; i++) {
    const seen = new Set<string>();
    const paths = (at[i] as Path[])
      .sort((a, b) => a.cost - b.cost)
      .filter((p) => {
        const key = `${p.total} ${p.now} ${p.part} ${p.at} ${p.bare}`;
        return !seen.has(key) && seen.add(key);
      })
      .slice(0, KEEP);
    if (!paths.length) continue;
    // Inside of a word it may still end, on an ending: হাজার দেড়ের, সাতশো আশিক.
    if (i > 0)
      for (const p of paths) {
        if (p.at < 2) continue;
        const rest = p.cost + after(i) + (starts.has(i) ? 0 : 0.2);
        const value = p.total + p.now;
        end(value, rest);
        // শো is short, and its sound is often lost: তেত্রিশ টাকা for তেত্রিশশো.
        if (p.at === 2 && p.now >= 1 && p.now <= (p.last || p.now % 1 ? 9.9 : 99))
          end(p.total + p.now * 100, rest + (p.last || p.now % 1 ? 0.35 : 0.4));
        if (p.at === 2 && !p.last) end(p.now * 1000, rest + 0.8);
      }
    if (i === heard.length) break;
    for (const w of WORDS) {
      const ends = soundsFrom(
        heard,
        i,
        w.sounds,
        w.step === "hundred" ? 0.7 : Math.max(0.35, w.sounds.length * BEND),
      );
      ends.forEach((cost, to) => {
        for (const p of paths) {
          const next = p.cost + cost <= most ? step(p, w, cost) : null;
          if (next) (at[to] as Path[]).push(next);
        }
      });
    }
  }
  return [...best].map(([value, cost]) => ({ value, cost })).sort((a, b) => a.cost - b.cost);
}
