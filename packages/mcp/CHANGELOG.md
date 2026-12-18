# bangla-kit-mcp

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
