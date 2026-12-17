# bangla-kit-mcp

An MCP server that gives AI assistants exact Bangla number words, taka cheque text, lakh and crore
formatting, digit conversion, text cleanup, Bangla calendar dates both ways, dates and times in
Bangla, relative time, short numbers (১.৩ কোটি), reading amounts like "1.5 crore", and checks for Bangladeshi
mobile numbers, NID, TIN, BIN, postcodes, bKash/Nagad/Upay/Rocket accounts and districts.

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

## Tools

| Tool                 | Input                                  | Example output                                 |
| -------------------- | -------------------------------------- | ---------------------------------------------- |
| `to_words`           | `number`, `hundred?`, `lakh?`          | বারো লক্ষ পঞ্চাশ হাজার                         |
| `to_taka`            | `amount`, `only?`                      | এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র |
| `format_lakh`        | `number`, `digits?`, `fractionDigits?` | ১২,৩৪,৫৬৭                                      |
| `convert_digits`     | `text`, `to`                           | 2026                                           |
| `clean_text`         | `text`, `digits?`                      | আমি ভাত খাই।                                   |
| `bangla_date`        | `date?`                                | JSON with ২২ কার্তিক ১৪৩৩                      |
| `from_words`         | `text`                                 | 1250000                                        |
| `to_ordinal`         | `n`, `style?`                          | দ্বিতীয়                                       |
| `bd_phone`           | `number`                               | JSON: valid, e164, display, operator           |
| `validate_bd_id`     | `kind`, `value`                        | JSON: valid, NID kind and birth year           |
| `bd_district`        | `district?`, `division?`               | JSON: Cumilla, কুমিল্লা, Chattogram            |
| `convert_land`       | `value`, `from?`, `to`, `profile?`     | JSON: 3600 sqft, profile, verified flag        |
| `convert_gold`       | `value`, `from?`, `to`, `profile?`     | JSON: 11.664 gram, profile, verified flag      |
| `convert_weight`     | `value`, `from?`, `to`, `profile?`     | JSON: 40 সের, profile, verified flag           |
| `gold_price`         | `weight`, `pricePerVori`, `making?`    | JSON: base, making, vat, total                 |
| `romanize_bangla`    | `text`, `scheme?`, `capitalize?`       | amar sonar bangla                              |
| `bangla_slug`        | `text`, `maxLength?`, `existing?`      | amar-sonar-bangla                              |
| `bijoy_to_unicode`   | `text`, `strict?`                      | আমার সোনার বাংলা (beta)                        |
| `unicode_to_bijoy`   | `text`, `strict?`, `latin?`            | Avgvi †mvbvi evsjv (beta)                      |
| `repair_bangla_text` | `text`, `mode?`                        | JSON: text, mode, changed                      |

All tools are read-only and never touch the network.

Test it with the MCP Inspector: `npx @modelcontextprotocol/inspector npx -y bangla-kit-mcp`.
