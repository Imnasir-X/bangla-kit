# bangla-kit-mcp

An MCP server that gives AI assistants exact Bangla number words, taka cheque text, lakh and crore
formatting, digit conversion, text cleanup and Bangla calendar dates.

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

## Tools

| Tool             | Input                                               | Example output                                 |
| ---------------- | --------------------------------------------------- | ---------------------------------------------- |
| `to_words`       | `number`, `hundred?`, `lakh?`, `maxFractionDigits?` | বারো লক্ষ পঞ্চাশ হাজার                         |
| `to_taka`        | `amount`, `only?`                                   | এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র |
| `format_lakh`    | `number`, `digits?`, `fractionDigits?`              | ১২,৩৪,৫৬৭                                      |
| `convert_digits` | `text`, `to`                                        | 2026                                           |
| `clean_text`     | `text`, `digits?`                                   | আমি ভাত খাই।                                   |
| `bangla_date`    | `date?`                                             | JSON with ২২ কার্তিক ১৪৩৩                      |
| `from_words`     | `text`                                              | 1250000                                        |
| `to_ordinal`     | `n`, `style?`                                       | ৪র্থ                                           |
| `verify_amount`  | `figure`, `words`                                   | JSON with `match`, `mismatch` or `unreadable`  |

All tools are read-only and never touch the network.

There is a matching [skill](../skills/bangla-amount-check/SKILL.md) that tells an assistant how to
walk an invoice and check every figure against its words.

Test it with the MCP Inspector: `npx @modelcontextprotocol/inspector npx -y bangla-kit-mcp`.
