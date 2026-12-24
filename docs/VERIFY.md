# Help check the data

The code in bangla-kit is tested. Some of the **data** behind it still needs a person who knows: a
native speaker, a jeweller, a land surveyor, or someone with the old Bijoy font. You do not need to
write code, and one list takes about ten minutes.

**[Open the review page](https://imnasir-x.github.io/bangla-kit/review/)**, pick a list, mark each
line right or wrong, and press **Send on GitHub**. Skip any line you are not sure about.

## What needs checking

| List                                                                                           | Lines | Who can help                           |
| ---------------------------------------------------------------------------------------------- | ----: | -------------------------------------- |
| [Number words, 0 to 99](https://imnasir-x.github.io/bangla-kit/review/#numbers)                |   100 | Any careful Bangla writer              |
| [Bangla words in English letters](https://imnasir-x.github.io/bangla-kit/review/#romanize)     |    77 | Any Bangla speaker                     |
| [Dictionary order](https://imnasir-x.github.io/bangla-kit/review/#sort)                        |    46 | Anyone with a Bangla dictionary        |
| [Land: কাঠা, বিঘা, কানি](https://imnasir-x.github.io/bangla-kit/review/#land)                  |    10 | Surveyors, land offices, property work |
| [Gold: ভরি, আনা, রতি](https://imnasir-x.github.io/bangla-kit/review/#gold)                     |     8 | Jewellers                              |
| [Weight: মণ, সের, পোয়া](https://imnasir-x.github.io/bangla-kit/review/#weight)                |    10 | Traders, or a published source         |
| [Bijoy words](https://imnasir-x.github.io/bangla-kit/review/#bijoy) (needs the SutonnyMJ font) |    62 | Print shops, press, government offices |
| [Bijoy characters](https://imnasir-x.github.io/bangla-kit/review/#glyphs) (needs SutonnyMJ)    |   293 | The same                               |

Two rules also need a source: that a VAT BIN has 9 digits, and that a Rocket account is the mobile
number plus one digit.

Every test run also compares the number words with the list in Unicode CLDR 49.1. The 13 that differ
are spelling choices (ঊনত্রিশ or উনত্রিশ, বিশ or কুড়ি), so a reviewer only needs to decide which spelling
a printed page should use.

## Leads for the unit values

These were found by searching. Nobody on the project has confirmed them yet, so a direct look at the
page, or a better source, counts as a review.

- Land: [Banglapedia, Agrometrology](https://en.banglapedia.org/index.php/Agrometrology) is reported
  to give 1 বিঘা = 33 শতক, with regional tables. Other sources report a bigha of 60 শতক in parts of
  Rangpur and about 48 in Dinajpur. bangla-kit has no profile for those yet.
- Land: [Katha on Wikipedia](<https://en.wikipedia.org/wiki/Katha_(unit)>) gives 720 square feet for
  Bangladesh and cites the Ministry of Land.
- Gold: newspaper reports of BAJUS prices use 11.664 grams for a ভরি.

## What happens to your answers

1. A maintainer corrects what is wrong and adds a test for it.
2. Your name goes into `reviewedBy` in the matching file under `packages/core/test/fixtures`, if you
   want it there.
3. A list counts as verified when **two** people who know the subject agree and nothing marked wrong
   is still open. Only then does the "beta" or "not yet verified" label come off.
