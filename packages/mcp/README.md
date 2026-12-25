# bangla-kit-mcp

An MCP server with 37 read-only tools for Bangla. It matches names across Bangla and English letters,
makes SMS cheaper, writes number words and cheque text, formats
lakh and crore, converts digits, cleans text, converts Bangla calendar dates both ways, writes dates
and times in Bangla, says relative time, shortens numbers (১.৩ কোটি), reads amounts like "1.5 crore",
finds hidden characters, sorts in dictionary order, counts SMS segments and cost, converts land, gold
and traditional weights, romanises text, makes URL slugs, converts Bijoy (beta), and checks Bangladeshi
mobile numbers, NID, TIN, BIN, postcodes, bKash/Nagad/Upay/Rocket accounts and districts.

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

## Load fewer tools

The full list of 37 tools takes space in the assistant's memory in every chat. If you only need some
of them, name the groups, or single tools:

```json
{
  "mcpServers": {
    "bangla-kit": {
      "command": "npx",
      "args": ["-y", "bangla-kit-mcp", "--only", "names,sms,to_taka"]
    }
  }
}
```

Groups: `money`, `numbers`, `names`, `sms`, `bijoy`, `text`, `speech`, `roman`, `dates`, `ids`, `units`.

## Tools

| Tool                     | Input                                               | Example output                                 |
| ------------------------ | --------------------------------------------------- | ---------------------------------------------- |
| `to_words`               | `number`, `hundred?`, `lakh?`, `maxFractionDigits?` | বারো লক্ষ পঞ্চাশ হাজার                         |
| `to_taka`                | `amount`, `only?`                                   | এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র |
| `format_lakh`            | `number`, `digits?`, `fractionDigits?`              | ১২,৩৪,৫৬৭                                      |
| `convert_digits`         | `text`, `to`                                        | 2026                                           |
| `clean_text`             | `text`, `digits?`                                   | আমি ভাত খাই।                                   |
| `bangla_date`            | `date?`                                             | JSON with ২২ কার্তিক ১৪৩৩                      |
| `from_words`             | `text`                                              | 1250000                                        |
| `verify_amount`          | `figure`, `words`                                   | JSON: match, mismatch or unreadable            |
| `to_ordinal`             | `n`, `style?`                                       | দ্বিতীয়                                       |
| `bd_phone`               | `number`                                            | JSON: valid, e164, display, operator           |
| `validate_bd_id`         | `kind`, `value`                                     | JSON: valid, NID kind and birth year           |
| `bd_district`            | `district?`, `division?`                            | JSON: Cumilla, কুমিল্লা, Chattogram            |
| `from_bangla_date`       | `text?` or `year`, `month`, `day`                   | JSON: 2026-04-14                               |
| `format_bangla_datetime` | `datetime?`, `weekday?`, `timeStyle?`               | বুধবার, ১৬ ডিসেম্বর ২০২৬, বিকাল ৪:৩০           |
| `relative_time`          | `datetime`, `base?`                                 | ৩ ঘণ্টা আগে                                    |
| `compact_number`         | `number`, `digits?`, `units?`                       | ১.৩ কোটি                                       |
| `parse_amount`           | `text`                                              | 1250000                                        |
| `check_bangla`           | `text`                                              | JSON: issues, positions, fixes                 |
| `normalize_bangla`       | `text`, `nukta?`, `digits?`                         | repaired Bangla text                           |
| `bangla_search_key`      | `text`, `loose?`                                    | a key so look-alike spellings match            |
| `sort_bangla`            | `items`                                             | JSON array in dictionary order                 |
| `sms_info`               | `text`, `costPerSegment?`, `recipients?`            | JSON: encoding, segments, cost                 |
| `optimize_sms`           | `text`, `costPerSegment?`, `recipients?`            | JSON: cheaper text, changes, cost              |
| `match_names`            | `a`, `b`                                            | JSON: score, verdict, reasons                  |
| `find_same_names`        | `names`, `other?`, `limit?`                         | JSON: pairs, best first                        |
| `convert_land`           | `value`, `from?`, `to`, `profile?`                  | JSON: 3600 sqft, profile, verified flag        |
| `convert_gold`           | `value`, `from?`, `to`, `profile?`                  | JSON: 11.664 gram, profile, verified flag      |
| `convert_weight`         | `value`, `from?`, `to`, `profile?`                  | JSON: 40 সের, profile, verified flag           |
| `gold_price`             | `weight`, `pricePerVori`, `making?`                 | JSON: base, making, vat, total                 |
| `read_spoken_bangla`     | `text`, `today?`                                    | দেড় হাজার টাকা is 1500                        |
| `write_for_speech`       | `text`                                              | পাঁচশো টাকা                                    |
| `banglish_to_bangla`     | `text`, `words?`, `english?`                        | টাকা কেটে নিছে কেন                             |
| `romanize_bangla`        | `text`, `scheme?`, `capitalize?`                    | amar sonar bangla                              |
| `bangla_slug`            | `text`, `maxLength?`, `existing?`                   | amar-sonar-bangla                              |
| `bijoy_to_unicode`       | `text`, `strict?`                                   | আমার সোনার বাংলা (beta)                        |
| `unicode_to_bijoy`       | `text`, `strict?`, `latin?`                         | Avgvi †mvbvi evsjv (beta)                      |
| `repair_bangla_text`     | `text`, `mode?`                                     | JSON: text, mode, changed                      |

All tools are read-only and never touch the network. `match_names` and `find_same_names` rank pairs for
a person to check. Two people can share a name, so do not use them alone to accept or refuse anyone:
see [docs/names.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/names.md).

There is a matching [skill](https://github.com/Imnasir-X/bangla-kit/blob/main/skills/bangla-amount-check/SKILL.md) that tells an assistant how to
walk an invoice and check every figure against its words.

Test it with the MCP Inspector: `npx @modelcontextprotocol/inspector npx -y bangla-kit-mcp`.
