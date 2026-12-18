import {
  HASANTA,
  NUKTA,
  RA,
  ZWJ,
  ZWNJ,
  isConsonant,
  isIndepVowel,
  isKar,
  isModifier,
} from "./bn-chars.js";

export interface Cluster {
  start: number;
  end: number;
  text: string;
  kind: "bn" | "bn-vowel" | "other";
  /** The cluster starts with a reph (র্). */
  reph: boolean;
  /** Consonant letters in order, nukta forms joined (ড় stays two code points: ড + nukta). */
  consonants: string[];
  /** Vowel signs in order. */
  kars: string[];
  /** ঁ ং ঃ in order. */
  mods: string[];
  /** The cluster ends with a visible hasanta (ত্ at the end of a word, or hasanta + ZWNJ). */
  finalHasanta: boolean;
}

function other(s: string, i: number): Cluster {
  const cp = s.codePointAt(i) as number;
  const end = i + (cp > 0xffff ? 2 : 1);
  return {
    start: i,
    end,
    text: s.slice(i, end),
    kind: "other",
    reph: false,
    consonants: [],
    kars: [],
    mods: [],
    finalHasanta: false,
  };
}

/**
 * Split text into Bangla letter clusters and single other code points.
 *
 * A Bangla cluster is: optional reph, a consonant, optional nukta, any number of
 * (hasanta + consonant) joins, then vowel signs and ঁ ং ঃ. A ZWNJ after a hasanta ends the
 * cluster, a ZWJ continues it. "র ZWJ ্ য" is ra with ya-phala, not a reph. Concatenating the
 * clusters always gives back the input.
 */
export function parseClusters(s: string): Cluster[] {
  const out: Cluster[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (isIndepVowel(c)) {
      let j = i + 1;
      const mods: string[] = [];
      while (isModifier(s[j])) mods.push(s[j++] as string);
      out.push({ ...other(s, i), end: j, text: s.slice(i, j), kind: "bn-vowel", mods });
      i = j;
      continue;
    }
    let j = i;
    let reph = false;
    if (c === RA && s[j + 1] === HASANTA && isConsonant(s[j + 2])) {
      reph = true;
      j += 2;
    }
    if (!isConsonant(s[j])) {
      out.push(other(s, i));
      i += out[out.length - 1]!.end - i;
      continue;
    }
    const consonants: string[] = [];
    let finalHasanta = false;
    for (;;) {
      let letter = s[j++] as string;
      if (s[j] === NUKTA) letter += s[j++];
      consonants.push(letter);
      // Look for a join: [ZWJ] hasanta [ZWJ|ZWNJ] consonant
      let k = j;
      if (s[k] === ZWJ && s[k + 1] === HASANTA) k++;
      if (s[k] !== HASANTA) break;
      k++;
      if (s[k] === ZWNJ) {
        j = k + 1;
        finalHasanta = true;
        break;
      }
      if (s[k] === ZWJ) k++;
      if (isConsonant(s[k])) {
        j = k;
        continue;
      }
      j = k;
      finalHasanta = true;
      break;
    }
    const kars: string[] = [];
    const mods: string[] = [];
    if (!finalHasanta) {
      while (isKar(s[j])) kars.push(s[j++] as string);
      while (isModifier(s[j])) mods.push(s[j++] as string);
    }
    out.push({
      start: i,
      end: j,
      text: s.slice(i, j),
      kind: "bn",
      reph,
      consonants,
      kars,
      mods,
      finalHasanta,
    });
    i = j;
  }
  return out;
}
