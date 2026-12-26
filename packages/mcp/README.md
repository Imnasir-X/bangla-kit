# bangla-kit-mcp

Exact Bangla for AI assistants. Ask Claude, Cursor or any MCP app about lakh and crore, the Bangla
calendar, a Bijoy file or a list of SMS, and it calls tested code instead of guessing. 47 tools, no
account, no API key, and nothing leaves your computer except what your assistant already sees.

## Claude Desktop: one file, no setup

1. Download **[bangla-kit.mcpb](https://github.com/Imnasir-X/bangla-kit/releases/latest/download/bangla-kit.mcpb)**.
2. Double-click it. If nothing opens, drag it into the Claude Desktop window, or use Settings >
   Extensions > Advanced settings > Install Extension.
3. Press Install. Both settings are optional: a folder with Bijoy files, and your kind of work.

Then ask: ৳১২,৫০,০০০ কথায় লেখো.

**বাংলায়:** উপরের ফাইলটি নামান, ডাবল ক্লিক করুন, তারপর Install চাপুন। আর কিছু ইনস্টল করতে হবে না।

It is for Windows and macOS. For a new version, download the file again and install it over the old one.

## Other apps

Cursor, VS Code and others need [Node.js](https://nodejs.org) 20 or later, and this in their MCP settings:

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

Claude Code:

```bash
claude mcp add bangla-kit -- npx -y bangla-kit-mcp
```

## What people use it for

| You say                                                      | What it does                                                                |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| "Check this reply against the customer's bill"               | Finds every amount and date that is not in the bill, in digits or in words  |
| "What are these 500 customers complaining about?"            | Counts the problems in Bangla, Banglish and English, the same way each time |
| "Check this SMS list. We pay 0.35 taka"                      | Wrong numbers, repeats, a cheaper text, and the cost before and after       |
| "Convert the files in this folder from Bijoy"                | Saves a Unicode copy beside each Word, Excel or PowerPoint file             |
| "Does the amount in words match on this cheque?"             | Says match, mismatch or unreadable, and the right words                     |
| "Is the name the same on the NID, certificate and passport?" | Compares Bangla and English spellings, and finds a swapped day and month    |

There are four ready-made requests, which many apps show as commands: `check_invoice`, `write_sms`,
`review_answer` and `complaint_report`.

## Load fewer tools

The full list takes about 11,000 tokens of the assistant's memory in every chat, and `--only telco` about 3,000. Name a set for your
work, a group, or single tools:

```json
{
  "mcpServers": {
    "bangla-kit": {
      "command": "npx",
      "args": ["-y", "bangla-kit-mcp", "--only", "telco"]
    }
  }
}
```

Sets: `telco`, `bank`, `office`, `school`, `shop`.

Groups: `money`, `numbers`, `names`, `sms`, `bijoy`, `text`, `speech`, `roman`, `dates`, `ids`, `papers`,
`guard`, `units`.

## Convert Bijoy files

The assistant can only convert files after you name a folder. It cannot open a file outside it, and it
never changes or replaces the original. The Bijoy converter is in beta, so compare the result with the
original.

```json
{
  "mcpServers": {
    "bangla-kit": {
      "command": "npx",
      "args": ["-y", "bangla-kit-mcp", "--files", "/home/me/letters"]
    }
  }
}
```

## One server for a team

```bash
BANGLA_KIT_TOKEN="a long secret" npx -y bangla-kit-mcp --http 3333 --host 0.0.0.0 --allow-host bangla.example.com
```

It serves Streamable HTTP at `/mcp`, and `/health` for a load balancer. It keeps nothing between requests,
so you can run several copies. Put it behind HTTPS, because it does not encrypt by itself. Without
`--host` only your own computer can reach it.

- It does not open to the network without a token of at least 16 characters.
- It refuses host names and websites that you did not allow.
- It refuses requests over 5 MB. `--files` does not work here.
- It logs no messages.

## Tools

| Tool                     | Input                                               | Example output                                       |
| ------------------------ | --------------------------------------------------- | ---------------------------------------------------- |
| `to_words`               | `number`, `hundred?`, `lakh?`, `maxFractionDigits?` | বারো লক্ষ পঞ্চাশ হাজার                               |
| `to_taka`                | `amount`, `only?`                                   | এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র       |
| `format_lakh`            | `number`, `digits?`, `fractionDigits?`              | ১২,৩৪,৫৬৭                                            |
| `convert_digits`         | `text`, `to`                                        | 2026                                                 |
| `clean_text`             | `text`, `digits?`                                   | আমি ভাত খাই।                                         |
| `bangla_date`            | `date?`                                             | JSON with ২২ কার্তিক ১৪৩৩                            |
| `from_words`             | `text`                                              | 1250000                                              |
| `verify_amount`          | `figure`, `words`                                   | JSON: match, mismatch or unreadable                  |
| `to_ordinal`             | `n`, `style?`                                       | দ্বিতীয়                                             |
| `bd_phone`               | `number`                                            | JSON: valid, e164, display, operator                 |
| `validate_bd_id`         | `kind`, `value`                                     | JSON: valid, NID kind and birth year                 |
| `bd_district`            | `district?`, `division?`                            | JSON: Cumilla, কুমিল্লা, Chattogram                  |
| `from_bangla_date`       | `text?` or `year`, `month`, `day`                   | JSON: 2026-04-14                                     |
| `format_bangla_datetime` | `datetime?`, `weekday?`, `timeStyle?`               | বুধবার, ১৬ ডিসেম্বর ২০২৬, বিকাল ৪:৩০                 |
| `relative_time`          | `datetime`, `base?`                                 | ৩ ঘণ্টা আগে                                          |
| `compact_number`         | `number`, `digits?`, `units?`                       | ১.৩ কোটি                                             |
| `parse_amount`           | `text`                                              | 1250000                                              |
| `check_bangla`           | `text`                                              | JSON: issues, positions, fixes                       |
| `normalize_bangla`       | `text`, `nukta?`, `digits?`                         | repaired Bangla text                                 |
| `bangla_search_key`      | `text`, `loose?`                                    | a key so look-alike spellings match                  |
| `sort_bangla`            | `items`                                             | JSON array in dictionary order                       |
| `sms_info`               | `text`, `costPerSegment?`, `recipients?`            | JSON: encoding, segments, cost                       |
| `optimize_sms`           | `text`, `costPerSegment?`, `recipients?`            | JSON: cheaper text, changes, cost                    |
| `match_names`            | `a`, `b`                                            | JSON: score, verdict, reasons                        |
| `find_same_names`        | `names`, `other?`, `limit?`                         | JSON: pairs, best first                              |
| `convert_land`           | `value`, `from?`, `to`, `profile?`                  | JSON: 3600 sqft, profile, verified flag              |
| `convert_gold`           | `value`, `from?`, `to`, `profile?`                  | JSON: 11.664 gram, profile, verified flag            |
| `convert_weight`         | `value`, `from?`, `to`, `profile?`                  | JSON: 40 সের, profile, verified flag                 |
| `gold_price`             | `weight`, `pricePerVori`, `making?`                 | JSON: base, making, vat, total                       |
| `read_spoken_bangla`     | `text`, `today?`                                    | দেড় হাজার টাকা is 1500                              |
| `write_for_speech`       | `text`                                              | পাঁচশো টাকা                                          |
| `banglish_to_bangla`     | `text`, `words?`, `english?`                        | টাকা কেটে নিছে কেন                                   |
| `romanize_bangla`        | `text`, `scheme?`, `capitalize?`                    | amar sonar bangla                                    |
| `bangla_slug`            | `text`, `maxLength?`, `existing?`                   | amar-sonar-bangla                                    |
| `bijoy_to_unicode`       | `text`, `strict?`                                   | আমার সোনার বাংলা (beta)                              |
| `unicode_to_bijoy`       | `text`, `strict?`, `latin?`                         | Avgvi †mvbvi evsjv (beta)                            |
| `repair_bangla_text`     | `text`, `mode?`                                     | JSON: text, mode, changed                            |
| `check_answer`           | `source`, `answer`                                  | JSON: each figure, found or not found                |
| `check_exam_answers`     | `answers`, `tolerance?`                             | JSON: right, wrong or unsure, with the reason        |
| `check_reaction`         | `reaction`                                          | JSON: balanced or not, atoms on both sides           |
| `hide_private_details`   | `text`, `names?`                                    | আমি [NAME_1], [PHONE_1]                              |
| `read_customer_messages` | `messages`                                          | JSON: complaints by topic, with examples             |
| `check_sms_campaign`     | `rows`, `costPerSegment`, `banglaCostPerSegment?`   | JSON: cost before and after, rows not to send        |
| `compare_papers`         | `kind`, `values`                                    | JSON: same, spelling, different, swapped             |
| `exact_age`              | `birth`, `on`                                       | JSON: 27 years, 9 months, 20 days                    |
| `bd_upazila`             | `name?`, `district?`                                | JSON: Shibganj, Bogura and Chapai Nawabganj          |
| `convert_bijoy_file`     | `path`                                              | JSON: the new file, words to check (needs `--files`) |

The answers are also given as data (`structuredContent`), with the shape published for each tool, so a program can use them without reading text.

No tool touches the network, and only `convert_bijoy_file` writes anything. `match_names` and `find_same_names` rank pairs for
a person to check. Two people can share a name, so do not use them alone to accept or refuse anyone:
see [docs/names.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/names.md).

There is a matching [skill](https://github.com/Imnasir-X/bangla-kit/blob/main/skills/bangla-amount-check/SKILL.md) that tells an assistant how to
walk an invoice and check every figure against its words.

## Test it

[`evals/questions.json`](https://github.com/Imnasir-X/bangla-kit/blob/main/packages/mcp/evals/questions.json) has 13 questions that need these tools, each with one right answer. Our tests run the
calls behind every question, so the answers stay true. They do not show how well an assistant picks the
tools. To see that, ask yours the questions and compare.

Or open the MCP Inspector: `npx @modelcontextprotocol/inspector npx -y bangla-kit-mcp`.
