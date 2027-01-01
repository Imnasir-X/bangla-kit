// How a Bangla word sounds, and how far apart two sounds are. A speech recogniser spells what it
// hears, so দেড় comes back as দের and পাঁচ as পাচ. Letters that sound alike share one sign here.

const nfc = (s: string): string => s.normalize("NFC");

const SIGNS = new Map<string, string>(
  Object.entries({
    ক: "k", খ: "K", গ: "g", ঘ: "G", ঙ: "N", "ং": "N", চ: "c", ছ: "C", জ: "j", য: "j", ঝ: "J", ঞ: "n",
    ট: "T", ঠ: "Q", ড: "D", ঢ: "X", ণ: "n", ত: "t", "ৎ": "t", থ: "H", দ: "d", ধ: "W", ন: "n",
    প: "p", ফ: "f", ব: "b", ভ: "v", ম: "m", র: "r", ল: "l", শ: "s", ষ: "s", স: "s", হ: "h",
    "ৰ": "r", "ৱ": "o",
    অ: "o", আ: "a", "া": "a", ই: "i", ঈ: "i", "ি": "i", "ী": "i", উ: "u", ঊ: "u", "ু": "u", "ূ": "u",
    ঋ: "ri", "ৃ": "ri", এ: "e", "ে": "e", ঐ: "oi", "ৈ": "oi", ও: "o", "ো": "o", ঔ: "ou", "ৌ": "ou",
  }),
); // prettier-ignore

const LATIN: readonly (readonly [string, string])[] = [
  ["chh", "C"], ["ksh", "K"], ["kh", "K"], ["gh", "G"], ["ch", "c"], ["jh", "J"], ["th", "H"],
  ["dh", "W"], ["ph", "f"], ["bh", "v"], ["sh", "s"], ["ng", "N"], ["ee", "i"], ["oo", "u"],
  ["ou", "u"], ["ay", "ai"], ["a", "a"], ["b", "b"], ["c", "k"], ["d", "d"], ["e", "e"], ["f", "f"],
  ["g", "g"], ["h", "h"], ["i", "i"], ["j", "j"], ["k", "k"], ["l", "l"], ["m", "m"], ["n", "n"],
  ["o", "o"], ["p", "p"], ["q", "k"], ["r", "r"], ["s", "s"], ["t", "t"], ["u", "u"], ["v", "v"],
  ["w", "o"], ["x", "ks"], ["y", "i"], ["z", "j"],
]; // prettier-ignore

const HASANTA = "\u09CD";
const NUKTA = "\u09BC";

/** One sign for each sound. Double letters count once. */
export function soundsOf(word: string): string {
  let out = "";
  const add = (s: string): void => {
    for (const c of s) if (out.at(-1) !== c) out += c;
  };
  if (/^[a-z]/i.test(word)) {
    let rest = word.toLowerCase();
    while (rest) {
      const hit = LATIN.find(([l]) => rest.startsWith(l));
      if (hit) add(hit[1]);
      rest = rest.slice(hit?.[0].length ?? 1);
    }
    return out;
  }
  const s = nfc(word);
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    const next = s[i + 1];
    if (next === NUKTA) {
      add(c === "য" ? "y" : "r");
      i++;
    } else if (c === HASANTA && next === "য" && s[i + 2] !== NUKTA) {
      // দ্যাড় has the vowel of "cat". Without an আ after it, it only doubles the letter.
      if (s[i + 2] === "\u09BE") {
        add("A");
        i++;
      }
      i++;
    } else if (c === HASANTA && next === "ব" && !/[মবল]$/.test(s.slice(0, i))) i++;
    // আ, ই and ও as letters of their own start a new sound: শা আলম is not সালম.
    else if (/[অ-ঔ]/.test(c)) out += SIGNS.get(c) ?? "";
    else add(SIGNS.get(c) ?? (/\d/.test(c) ? c : ""));
  }
  return out;
}

const NEAR = new Map<string, number>();
const near = (cost: number, pairs: string): void => {
  for (const p of pairs.split(" ")) {
    NEAR.set(p, cost);
    NEAR.set((p[1] as string) + (p[0] as string), cost);
  }
};
near(0.15, "eA");
near(0.3, "kK gG cC jJ TQ DX tH dW pf bv aA ou nN");
near(0.35, "Cs cs sK");
near(0.4, "tT dD ie kg TD QD HQ WX rD tQ fv yi ye yj");
near(0.5, "sh ph fh bp nm ln eo ae cj Cj td Td Rl lr io iu ao");

/** What it costs to lose or add a sound. A vowel comes and goes more easily than a consonant. */
const LOOSE: Record<string, number> = {
  o: 0.12, i: 0.2, y: 0.2, u: 0.5, e: 0.35, A: 0.35, a: 0.35, h: 0.3, n: 0.4, N: 0.4, r: 0.6,
}; // prettier-ignore
/** The last vowel tells মনির from মনিরা and সাতান্ন from সাতান্নই, so it weighs more. */
const LAST: Record<string, number> = { a: 0.55, i: 0.5, e: 0.4 };
const looseAt = (word: string, i: number): number => {
  const c = word[i] as string;
  return (i === word.length - 1 ? LAST[c] : undefined) ?? LOOSE[c] ?? 0.9;
};

/** How different two words sound. 0 is the same, about 0.5 is one clear difference. */
export function soundGap(a: string, b: string, limit = 2): number {
  if (a === b) return 0;
  let row = [0];
  for (let j = 0; j < b.length; j++) row.push((row[j] as number) + looseAt(b, j));
  for (let i = 0; i < a.length; i++) {
    const c = a[i] as string;
    const gone = looseAt(a, i);
    const next = [(row[0] as number) + gone];
    let least = next[0] as number;
    for (let j = 0; j < b.length; j++) {
      const d = b[j] as string;
      const swap = c === d ? 0 : (NEAR.get(c + d) ?? 1.1);
      const cost = Math.min(
        (row[j] as number) + swap,
        (row[j + 1] as number) + gone,
        (next[j] as number) + looseAt(b, j),
      );
      next.push(cost);
      least = Math.min(least, cost);
    }
    if (least > limit) return Infinity;
    row = next;
  }
  // 0.30000000000000004 must not fail a limit of 0.3.
  return Math.round((row.at(-1) as number) * 1000) / 1000;
}

/**
 * How close a stretch of `heard` that starts at `from` comes to `word`, for every place the stretch can end.
 * The place is the index, and one that costs more than `limit` is left out.
 */
export function soundsFrom(heard: string, from: number, word: string, limit: number): number[] {
  let row = [0];
  for (let j = 0; j < word.length; j++) row.push((row[j] as number) + looseAt(word, j));
  const out: number[] = [];
  for (let i = from; i < heard.length; i++) {
    const c = heard[i] as string;
    const gone = LOOSE[c] ?? 0.9;
    const next = [(row[0] as number) + gone];
    let least = next[0] as number;
    for (let j = 0; j < word.length; j++) {
      const d = word[j] as string;
      const cost = Math.min(
        (row[j] as number) + (c === d ? 0 : (NEAR.get(c + d) ?? 1.1)),
        (row[j + 1] as number) + gone,
        (next[j] as number) + looseAt(word, j),
      );
      next.push(cost);
      least = Math.min(least, cost);
    }
    if (least > limit) break;
    row = next;
    const cost = row[word.length] as number;
    if (cost <= limit) out[i + 1] = cost;
  }
  return out;
}

/** Some recognisers mix in Devanagari letters: टাকা. The two scripts line up in Unicode. */
export function oneScript(text: string): string {
  return nfc(
    text
      .replace(/[\u0901-\u0903\u0905-\u094D\u0966-\u096F]/g, (c) => {
        const bn = String.fromCharCode(c.charCodeAt(0) + 0x80);
        return /[\u0980-\u09FF]/.test(bn) && /\p{L}|\p{M}|\p{N}/u.test(bn) ? bn : c;
      })
      .replace(/ৰ/g, "র")
      .replace(/[\u200B-\u200D\uFEFF]/g, ""),
  );
}
