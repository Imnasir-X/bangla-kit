# bangla-kit

Accurate Bangla numbers, taka, digits, text and dates for JavaScript, plus an MCP server so AI assistants stop getting Bangla numbers wrong.

[![npm](https://img.shields.io/npm/v/bangla-kit.svg)](https://www.npmjs.com/package/bangla-kit)
[![CI](https://github.com/Imnasir-X/bangla-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/Imnasir-X/bangla-kit/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](#tests)
[![bundle size](https://img.shields.io/bundlephobia/minzip/bangla-kit)](https://bundlephobia.com/package/bangla-kit)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![M8ven Verified](https://m8ven.ai/badge/mcp/imnasir-x-bangla-kit-kjr43z?variant=verified&v=0747e66bfe01e648472bee0da5a5f9f5)](https://m8ven.ai/mcp/imnasir-x-bangla-kit-kjr43z?s=readme)

| Package                          | What it is                                              |
| -------------------------------- | ------------------------------------------------------- |
| [`bangla-kit`](packages/core)    | Zero-dependency, fully typed core library (ESM and CJS) |
| [`bangla-kit-mcp`](packages/mcp) | MCP server exposing every function as a tool            |

## Install

```bash
npm install bangla-kit
```

## Examples

```ts
import { toWords, toTaka, formatLakh, toBanglaDate } from "bangla-kit";

toWords(1250000); // "বারো লক্ষ পঞ্চাশ হাজার"
toTaka(1250.5); // "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র"
formatLakh(123456789, { digits: "bn" }); // "১২,৩৪,৫৬,৭৮৯"
toBanglaDate("2026-11-07").formatted; // "২২ কার্তিক ১৪৩৩"
```

## Use it from Claude, Cursor or any MCP client

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

Then ask: "Write ৳12,50,000.75 on a cheque in Bangla." The assistant calls `to_taka` and gets
`বারো লক্ষ পঞ্চাশ হাজার টাকা পঁচাত্তর পয়সা মাত্র`, exactly.

It can also go the other way. Ask it to check an invoice line and it calls `verify_amount` with the
figure and the words, then reports `match`, `mismatch` or `unreadable` — with the words the figure
should have had. There is a matching [skill](skills/bangla-amount-check/SKILL.md) you can give your
assistant.

<!-- Demo GIF: docs/demo.gif (Claude using the to_taka tool) -->

## API (v0.2)

| Function                                                                      | Does                                                                                                                                                                                     |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toWords(n, opts?)`                                                           | Number to Bangla words. Handles 0, negatives, decimals, bigint, Bangla-digit strings. Options: `hundred: "formal" \| "colloquial"`, `lakh: "লক্ষ" \| "লাখ"`, `negativeWord`, `pointWord` |
| `toTaka(n, opts?)`                                                            | Cheque-style taka and poisha with মাত্র. Poisha round half up                                                                                                                            |
| `formatLakh(n, opts?)`                                                        | 12,34,56,789 grouping, `digits: "bn"`, `fractionDigits`                                                                                                                                  |
| `toBanglaDigits(s)` / `toEnglishDigits(s)` / `convertDigits(s, "bn" \| "en")` | Digit conversion                                                                                                                                                                         |
| `cleanText(s, opts?)`                                                         | NFC, invisible characters removed (ZWJ and ZWNJ kept), spaces collapsed, dari (।) fixed, Markdown table pipes kept                                                                       |
| `toBanglaDate(date?, opts?)`                                                  | Bangladesh national calendar (Bangabda, 2019 revision): year, month, day, month name, season, weekday, formatted                                                                         |
| `verifyAmount(figure, words)`                                                 | Check a figure against Bangla words. Exact poisha comparison with `bigint`; returns `match`, `mismatch` or `unreadable`, both values and the expected words                              |

Invalid input throws a `TypeError` or `RangeError`; it never returns a wrong word silently.

## Accuracy

Bangla number words from 1 to 99 are irregular, so each is a hand-written entry, kept in a
[golden fixture](packages/core/test/fixtures/words-0-99.json) and diffed on every test run. The list
is maintainer-reviewed; an independent native-speaker sign-off is still pending. Spelling follows
the Bangla Academy list (for example ২৮ আটাশ, ৫২ বাহান্ন, ৮৮ আটাশি). Common alternative spellings
are accepted when reading words back with `fromWords`, but never produced. Found a word you disagree
with? Open an issue with a source.

Every integer from 0 to 20,000, and thousands of random values up to 10^20, are checked by a round trip
`fromWords(toWords(n)) === n`, in both the formal (এক শত, লক্ষ) and colloquial (একশো, লাখ) styles.

The calendar follows the 2019 revision used in Bangladesh: ১ বৈশাখ is 14 April, ২১ ফেব্রুয়ারি is ৮ ফাল্গুন,
১৬ ডিসেম্বর is ১ পৌষ. The West Bengal calendar differs and is planned as an option.

## Tests

```bash
pnpm install
pnpm test
pnpm coverage    # 100% lines
pnpm build
```

## Roadmap

- West Bengal calendar option
- Bangla to Gregorian date conversion

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues get a reply within 24 hours.

## License

MIT, by [Nasir Khan](https://github.com/Imnasir-X).
