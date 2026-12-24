# Bijoy (SutonnyMJ) converter: status and how to help verify it

`bijoyToUnicode`, `unicodeToBijoy`, `detectBanglaEncoding` and `repairBanglaText` are **beta**.

## What is solid

- The engine: prefix vowel signs (ি ে ৈ) are moved after their cluster, the reph glyph is moved to the
  front of its cluster (whether it was typed before or after a vowel sign), phala / vowel sign /
  candrabindu order is fixed, and the result is NFC.
- Round trips: 3,000 seeded random words go Unicode → Bijoy → Unicode unchanged, and canonical Bijoy
  survives Bijoy → Unicode → Bijoy. The converted text passes `checkBangla` with no errors.

## Whole files

`convertOffice` (in `bangla-kit/office`), `npx bangla-kit convert` and the
[web page](https://imnasir-x.github.io/bangla-kit/bijoy-to-unicode/) convert .docx, .xlsx and .pptx
files. The Python, PHP and Java versions do the same.

- Only text in a Bijoy font is changed. The font comes from the text itself, its style, the document
  default or the theme. Names ending in MJ are known. Name others with `--bijoy-font`.
- Some things cannot be converted safely, so they are counted in the report: number cells in a Bijoy
  font (they now show 123, not ১২৩), automatic list numbers, text inside formulas, and inserted symbols.
- Old .doc, .xls and .ppt files need LibreOffice, or open them in Office and choose Save As.
- **Tested with** files made by python-docx, openpyxl, python-pptx and LibreOffice. **Not yet tested**
  with a real old Bijoy document, or by opening the result in Microsoft Office. If you have one, please
  tell us what happened.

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

In December 2026 the table was compared with three more MIT packages, read as data and not run:
`legacy-font-converter`, `@kovapdf/bijoy-unicode` and `bijoy2unicode`. Every full letter and vowel sign
agreed. They also read conjuncts built from half letters (`¯_` for স্থ, `` š` `` for ন্দ), which this table
did not, so those spellings were added for reading. These packages share ancestors too, so this is
still not a check against the real font. Two glyphs are disputed: `²` (ক্ষ্ম here, ক্ষ্ণ in one package)
and `¹` (not converted here: জ্ঞ in two, গ্গ in one).
