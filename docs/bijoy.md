# Bijoy (SutonnyMJ) converter: status and how to help verify it

`bijoyToUnicode`, `unicodeToBijoy`, `detectBanglaEncoding` and `repairBanglaText` are **beta**.

## What is solid

- The engine: prefix vowel signs (ি ে ৈ) are moved after their cluster, the reph glyph is moved to the
  front of its cluster (whether it was typed before or after a vowel sign), phala / vowel sign /
  candrabindu order is fixed, and the result is NFC.
- Round trips: 3,000 seeded random words go Unicode → Bijoy → Unicode unchanged, and canonical Bijoy
  survives Bijoy → Unicode → Bijoy. The converted text passes `checkBangla` with no errors.

## What is not verified

The glyph table (`packages/core/src/bijoy-data.ts`) was assembled from the glyph lists of published MIT
converters, which share a common ancestor. Their agreement is **not** independent verification. Nobody
has yet checked each glyph against the real SutonnyMJ font. Specifically unverified:

1. Every glyph in the table (`test/fixtures/bijoy-glyphs.json`, status `unverified`).
2. Which of `†`/`‡` and `ˆ`/`‰` the font uses at the start and in the middle of a word (the engine uses
   the narrow glyph at the start of a word).
3. The glyph variants chosen after particular consonants (`Kz` instead of `Ky`, `N„` instead of `N…`,
   ra-phala `Ö`, `«`).
4. That ra + ya-phala is written with a ZWJ (`র‍্য`).
5. The 62 golden pairs (`test/fixtures/bijoy-golden.json`). Only three are published examples; the
   rest were produced by this library.

## How to verify (needs a Windows or LibreOffice machine with SutonnyMJ, or any old Bijoy .doc)

The quick way: open the [review page](https://imnasir-x.github.io/bangla-kit/review/#bijoy) on a
computer that has SutonnyMJ. It draws each Bijoy word in your font next to the Unicode word, and you
say whether they match. That checks reading Bijoy. To check **writing** Bijoy (points 2 and 3 above),
type the words yourself:

1. Open the golden file. For each Unicode word, type it with a Bijoy keyboard in SutonnyMJ.
2. Switch the font to Arial and copy the visible characters. Those are the Bijoy characters.
3. Compare with the `bijoy` value. Fix the table, or the fixture, where they differ.
4. Put your name in `reviewedBy` and set the case `confidence` to `owner-captured`.
5. `RELEASE=1 pnpm test` fails until both fixtures have a reviewer.

## Credits

The glyph list was derived from `@abdalgolabs/ansi-unicode-converter` (MIT, Copyright (c) 2026
abdnahid) and cross-read against `bijoy-unicode-converter` (MIT). One typo in the first was not copied
(`×~` mapped to a lowercase `x‚`).
