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

## Sources for the unit values

Read on 24 December 2026.

| Value                                                                | Source                                                                                                                                                                               |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 বিঘা = 33 শতক = 20 কাঠা                                            | [Banglapedia, Agrometrology](https://en.banglapedia.org/index.php/Agrometrology): Rajshahi, Bogura, Gaibandha. Also 33 শতক in Pabna, Kushtia, Mymensingh                             |
| 1 কানি = 40 শতক, 1 গণ্ডা = 2 শতক                                     | The same page, Chattogram. It also gives a কানি of 160 শতক                                                                                                                           |
| 1 কাঠা = 720 sq ft, 1 বিঘা = 20 কাঠা                                 | [Wikipedia, Katha](<https://en.wikipedia.org/wiki/Katha_(unit)>). Not enough alone, so it stays unverified                                                                           |
| 1 ভরি = 11.664 g                                                     | Worked out from eight [BAJUS prices](https://thefinancialexpress.com.bd/trade/gold-price-rises-by-tk-4374-per-bhori). Each is a whole price per gram times 11.664. None fits 11.6638 |
| 1 আনা = 0.729 g, 1 রতি = 0.1215 g                                    | [IIFL](https://www.iifl.com/bn/blogs/gold-loans/ana-gold-weight-in-grams), an Indian gold lender, seen in search results. The same as 16 আনা and 96 রতি to the ভরি                   |
| 1 তোলা = 180 grains, 5 তোলা = 1 ছটাক, 16 ছটাক = 1 সের, 40 সের = 1 মণ | [Wikipedia, Tola](<https://en.wikipedia.org/wiki/Tola_(unit)>). Banglapedia also gives 80 তোলা and 40 সের                                                                            |

The বিঘা is not one size. Banglapedia gives 30 শতক in Tangail, 48 in Dinajpur, 52 in Faridpur, 60 in Rangpur
and 66 in Khulna, and a কানি of 120 in Noakhali. Ask which one a deed means, or pass your own profile.

## What happens to your answers

1. A maintainer corrects what is wrong and adds a test for it.
2. Your name goes into `reviewedBy` in the matching file under `packages/core/test/fixtures`, if you
   want it there.
3. A unit counts as verified when it has a published source, listed above. Any other list counts as
   verified when **two** people who know the subject agree and nothing marked wrong
   is still open. Only then does the "beta" or "not yet verified" label come off.
