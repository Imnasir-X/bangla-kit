/** One way to write every letter: ড়, ঢ় and য় as one code point, and no joiners. */
export const tidy = (s) =>
  s
    .normalize("NFC")
    .replace(/[\u200C\u200D]/g, "")
    .replace(/\u09A1\u09BC/g, "\u09DC")
    .replace(/\u09A2\u09BC/g, "\u09DD")
    .replace(/\u09AF\u09BC/g, "\u09DF");
