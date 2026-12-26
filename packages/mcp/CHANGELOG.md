# bangla-kit-mcp

## 0.9.0

### Minor Changes

- 090f9bb: New `bangla-kit/exam` marks short exam answers in maths, physics, chemistry, biology and other subjects, in Bangla or English. `checkExamAnswer("১/৩", "এক তৃতীয়াংশ")` is right, ৫ সেমি is 0.05 m, (x+1)² is x²+2x+1 and AaBb is not Aabb. It says "wrong" only when it understood both answers and leaves the rest to a teacher. `checkReaction` says whether a chemical reaction is balanced. The MCP server has both as `check_exam_answers` and `check_reaction`, and a new set `--only school`. **Beta**

### Patch Changes

- Updated dependencies [090f9bb]
  - bangla-kit@0.9.0

## 0.8.0

### Minor Changes

- 989b724: Banglish is read by the whole sentence. The new package `bangla-kit-banglish` has a 4.5 MB model that runs offline: "boi pore ghumabo" becomes বই পড়ে ঘুমাবো, and "kajer pore bari jabo" becomes কাজের পরে বাড়ি যাবো. Pass it to `banglishToBangla(text, { model })`. The MCP server uses it by itself. It knows 12,400 English words by how they sound (tiger টাইগার, cute কিউট). On 6,767 words of Wikipedia sentences that people wrote in Banglish, 87.5% are right, up from 79.6%. On 1,993 words of chat that an AI model wrote for the test, 96.3% are right, against 90.7% without the model. Verb forms such as ঘুমাবো and পাঠাচ্ছি and about 110 everyday chat words are now in the word list.

### Patch Changes

- Updated dependencies [989b724]
  - bangla-kit@0.8.0

## 0.7.2

### Patch Changes

- 8994b5e: `checkAnswer` and `check_answer` know the ending in ১৭ জুলাইয়ের মধ্যে. Before, a right date in July was reported as wrong.
- Updated dependencies [8994b5e]
  - bangla-kit@0.7.2

## 0.7.1

### Patch Changes

- 4e26f74: `checkAnswer` and `check_answer` no longer warn about a right date that is written another way: ১৫ জানুয়ারির মধ্যে, ১৫ তারিখের মধ্যে, জানুয়ারির ১৫ তারিখ, ২০২৭ সালের ১৫ জানুয়ারি, ৫ থেকে ৯ জানুয়ারি, 15-Jan-2027, by the 15th. They now find a wrong date in words, such as ষোলো জানুয়ারি.

  `readFigures` gives "---15" for a day with no month and "2026-12" for a month with no day. "15 January 2050 taka" is a date and an amount, and "5 marks" is not 5 March. A text of 100,000 empty lines took five seconds, and now a fraction of one.

- Updated dependencies [4e26f74]
  - bangla-kit@0.7.1

## 0.7.0

### Minor Changes

- a6f8d1d: One-click install for Claude Desktop: download `bangla-kit.mcpb` from the release, double-click it and press Install. It needs no Node.js and no settings file. You can choose a folder with Bijoy files, and the kind of work, in the settings.

  When the folder for `--files` is removed while the server runs, `convert_bijoy_file` now says so.

## 0.6.0

### Minor Changes

- 253109c: A server that a company can rely on.

  - **Whole jobs**: `check_answer` compares the figures in a reply with the bill it is about, `read_customer_messages` counts complaints, `check_sms_campaign` checks a list before you pay for it, `hide_private_details`, `compare_papers`, `exact_age` and `bd_upazila`.
  - **Bijoy files**: `convert_bijoy_file` converts Word, Excel and PowerPoint files in the one folder you name with `--files`. It never replaces a file.
  - **One server for a team**: `--http` serves Streamable HTTP, with a token, allowed host names and a health check.
  - **Answers as data**: every tool publishes the shape of its answer and returns `structuredContent`.
  - **Guidance**: the assistant is told when to use which tool, and errors say how to put them right. Four ready-made prompts.
  - **Sets**: `--only telco`, `bank`, `office` or `shop` loads the tools for one kind of work.
  - Every input has a size limit, and `check_bangla` returns the first 100 problems and the total.

  In the text answers, `sort_bangla` now gives `{ items }`, and `bd_district` gives `{ district }`, `{ districts }` or `{ divisions }`. JSON has no line breaks any more.

## 0.5.0

### Minor Changes

- b18cbfd: New `bangla-kit/banglish`: `banglishToBangla()` turns Bangla typed in English letters into Bangla script. "taka kete nise keno" becomes "টাকা কেটে নিছে কেন". It works from a list of 61,000 words with no AI and no internet, and each word says whether it is sure and what else it could be. How it was measured is in docs/banglish.md. New MCP tool: `banglish_to_bangla`.
- b18cbfd: New `bangla-kit/voice`. `fromSpeech()` finds exact amounts, phone numbers, dates, times, codes and percentages in spoken Bangla: দেড় হাজার টাকা is 1500. When words can mean two things, such as কাল, it says so and gives the choices. `toSpeech()` writes the figures in a text the way a voice should say them. New MCP tools: `read_spoken_bangla` and `write_for_speech`.

  `fromWords()` and `parseAmount()` now read সাড়ে, সোয়া, পৌনে, দেড় and আড়াই.

  `readFigures()` and `checkAnswer()` no longer read কয়েক হাজার, হাজার হাজার or বার বার as exact numbers, and they read দেড়শো and সোয়া লাখ.

### Patch Changes

- Updated dependencies [b18cbfd]
- Updated dependencies [b18cbfd]
- Updated dependencies [b18cbfd]
  - bangla-kit@0.7.0

## 0.4.0

### Minor Changes

- e363937: `--only names,sms` loads only the groups or tools you name, so the tool list takes less of the assistant's memory. Without it, all 34 tools load as before.

### Patch Changes

- e363937: Land, gold and weight: `verified` now answers for the units in each conversion, not for a whole profile, and the values were checked against published sources. An acre, a ভরি or a মণ is now `verified: true`. A কাঠা of 720 square feet, a পয়েন্ট and a পোয়া are still `false`. No size changed.
- Updated dependencies [e363937]
- Updated dependencies [e363937]
  - bangla-kit@0.6.0

## 0.3.2

### Patch Changes

- Updated dependencies [61cee82]
  - bangla-kit@0.5.0

## 0.3.1

### Patch Changes

- Updated dependencies [c1b327f]
- Updated dependencies [a114c1b]
- Updated dependencies [12b8221]
  - bangla-kit@0.4.0

## 0.3.0

### Minor Changes

- 07a9559: `bangla-kit-mcp` gains a `verify_amount` tool that checks a figure against Bangla amount words and
  returns `match`, `mismatch` or `unreadable` with the expected words. There is a
  `bangla-amount-check` skill for invoice and cheque checking.
- 5748d46: Name matching. New in `bangla-kit`: `matchNames` compares two names in Bangla or English letters and gives a score, a verdict (`match`, `review` or `different`) and the reasons; `findNamePairs` finds the same names in a list or between two lists; `nameKeys` gives keys for your own database; `explainNameMatch` writes the reasons in one line. It ranks pairs for a person to check and must not decide on its own. How it was measured is in docs/names.md. New MCP tools: `match_names` and `find_same_names`.
- 5748d46: Cheaper SMS. New in `bangla-kit`: `optimizeSms` replaces characters that force the expensive Unicode encoding (৳, curly quotes, long dashes, hidden spaces) without changing a word, lists every change, and gives the cost before and after for any number of recipients and for two different rates. New MCP tool: `optimize_sms`.

### Patch Changes

- b0bf445: Input fixes across the core:

  - `cleanText` keeps the pipes in Markdown tables instead of turning them into dari.
  - Numeric strings accept commas only as Western `1,234,567` or lakh `12,34,567` grouping.
  - `toBanglaDate` accepts only `YYYY-MM-DD` or an ISO date and time. A datetime without an offset is Bangladesh wall time; `Z` and explicit offsets convert as an instant.
  - `toWords` rounds long JavaScript decimals to 10 places by default, with a new `maxFractionDigits` option. `to_words` exposes it.
  - `toDateOrdinal(32)` now throws `RangeError`.

- Updated dependencies [07a9559]
- Updated dependencies [5748d46]
- Updated dependencies [5748d46]
- Updated dependencies [5748d46]
- Updated dependencies [b0bf445]
- Updated dependencies [ec5bd93]
- Updated dependencies [a951a86]
- Updated dependencies [5748d46]
  - bangla-kit@0.3.0

## 0.2.0

### Minor Changes

- 2a5b088: Bangladeshi form fields. New in `bangla-kit`: `parsePhone`, `isValidPhone`, `normalizePhone` and `formatPhone` for mobile numbers in any format, with the operator by prefix; `parseNid`, `isValidNid`, `isValidTin`, `isValidBin`, `isValidPostcode`, `isValidWalletNumber` and `normalizeWalletNumber` (bKash, Nagad, Upay, Rocket); `DIVISIONS`, `DISTRICTS`, `findDistrict`, `findDivision` and `districtsOf` with English, Bangla and old spellings. New `bangla-kit/zod` entry with `bdPhone`, `bdNid`, `bdTin`, `bdBin`, `bdPostcode`, `bdWallet` and `bdDistrict` schemas (Zod is an optional peer dependency). New MCP tools: `bd_phone`, `validate_bd_id` and `bd_district`. The MCP server is now listed in the official MCP registry as `io.github.Imnasir-X/bangla-kit`.
- 8dc3d9e: Bijoy (SutonnyMJ) converter, beta. New in `bangla-kit`: `bijoyToUnicode`, `unicodeToBijoy`, `detectBanglaEncoding` and `repairBanglaText` turn legacy Bijoy text (the gibberish that old Word files and PDFs paste as, like `Avgvi †mvbvi evsjv`) into Unicode and back, and repair pasted text. The glyph table is taken from published open-source converters and is not yet verified against the real font; see docs/bijoy.md. New MCP tools: `bijoy_to_unicode`, `unicode_to_bijoy`, `repair_bangla_text`.
- 6b42709: Dates, times and amounts. New in `bangla-kit`: `fromBanglaDate` (Bangla calendar to Gregorian, the exact inverse of `toBanglaDate`), `formatGregorianDate` ("১৪ ডিসেম্বর ২০২৬"), `formatTime` and `timeOfDay` ("বিকাল ৪:৩০", "সকাল ৭টা"), `relativeTime` ("৩ দিন আগে"), `compactNumber` ("১.৩ কোটি") and `parseAmount` ("১২ লাখ ৫০ হাজার", "1.5 crore", "৳ ২.৫ কোটি টাকা"). New MCP tools: `from_bangla_date`, `format_bangla_datetime`, `relative_time`, `compact_number` and `parse_amount`.
- c73e90d: Romanisation and slugs. New in `bangla-kit`: `romanize` (a readable `simple` scheme with official district and division spellings, and a strict `iso` scheme based on ISO 15919) and `slugify` (URL slugs from Bangla or mixed text, with `keepBangla`, a length limit and collision-free `-2`, `-3` suffixes). The simple scheme is a documented heuristic. New MCP tools: `romanize_bangla`, `bangla_slug`.
- c9d8d60: SMS counter. New in `bangla-kit`: `smsInfo` counts SMS segments the standard way (GSM-7 160/153, UCS-2 70/67, emoji as two units, extension characters never split), lists the characters that force Unicode, and works out the exact cost for any number of recipients. Limits can be overridden for gateways that count differently. New MCP tool: `sms_info`.
- 714a2a2: Text health check. New in `bangla-kit`: `checkBangla` and `normalizeBangla` (find and repair invisible characters, misplaced joiners, vowel signs in PDF order, mixed ড় forms, old khanda-ta, mixed digits and look-alike characters, with exact positions), `banglaSearchKey` (with a `loose` mode) for searching and de-duplication, `compareBangla` and `banglaSortKey` for Bangla dictionary order that does not depend on the ICU version, and `splitGraphemes`, `graphemeLength` and `truncateText` that keep conjuncts, vowel signs and emoji whole. New MCP tools: `check_bangla`, `normalize_bangla`, `bangla_search_key` and `sort_bangla`.
- 9abcca9: Bangladeshi units. New in `bangla-kit`: `convertLand` (কাঠা, বিঘা, শতক, একর, ছটাক, বর্গফুট, regional কানি/গণ্ডা), `convertGold` (ভরি, আনা, রতি, পয়েন্ট), `convertWeight` (মণ, সের, তোলা), `parseMeasure`, `formatMeasure` (deed-style, with Bangla words) and `goldPrice` (making charge and VAT, no default price or VAT). All arithmetic is exact. Local unit sizes differ by region, so every result names the profile used and whether it is verified. New MCP tools: `convert_land`, `convert_gold`, `convert_weight`, `gold_price`.

### Patch Changes

- Updated dependencies [2a5b088]
- Updated dependencies [8dc3d9e]
- Updated dependencies [6b42709]
- Updated dependencies [c73e90d]
- Updated dependencies [c9d8d60]
- Updated dependencies [714a2a2]
- Updated dependencies [9abcca9]
  - bangla-kit@0.2.0

## 0.1.0

### Minor Changes

- 2ca1ffb: First release: toWords, toTaka, formatLakh, digit conversion, cleanText, toBanglaDate (Bangladesh 2019 calendar), fromWords (with common spelling variants), toOrdinal and toDateOrdinal, plus an MCP server with one tool per function.

### Patch Changes

- Updated dependencies [2ca1ffb]
  - bangla-kit@0.1.0
