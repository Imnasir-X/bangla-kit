/** A word of the message. */
export interface Token {
  /** In small letters, with English digits. */
  t: string;
  start: number;
  end: number;
  /** The first word after a break: a new line, a comma, or a number that was taken out. */
  first: boolean;
  /** Written against the word before it: the A of 6A and of 5/A. */
  glued: boolean;
}

const WORD = /[a-z]+(?:['’][a-z]+)*|\d+(?:[./]\d+)*|[\u0980-\u09FF\u200C\u200D]+/g;

/** The words, and where a new part starts. */
export function tokenize(t: string): Token[] {
  const tokens: Token[] = [];
  let end = 0;
  for (const m of t.matchAll(WORD)) {
    const gap = t.slice(end, m.index);
    tokens.push({
      t: m[0].replace(/ঃ+$/, ""),
      start: m.index,
      end: m.index + m[0].length,
      glued: end > 0 && /^[/-]?$/.test(gap),
      first: tokens.length === 0 || /[\n,;।|?]|\.\s| \/ /.test(gap),
    });
    end = m.index + m[0].length;
  }
  return tokens;
}
