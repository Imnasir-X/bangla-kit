---
"bangla-kit-mcp": minor
---

A server that a company can rely on.

- **Whole jobs**: `check_answer` compares the figures in a reply with the bill it is about, `read_customer_messages` counts complaints, `check_sms_campaign` checks a list before you pay for it, `hide_private_details`, `compare_papers`, `exact_age` and `bd_upazila`.
- **Bijoy files**: `convert_bijoy_file` converts Word, Excel and PowerPoint files in the one folder you name with `--files`. It never replaces a file.
- **One server for a team**: `--http` serves Streamable HTTP, with a token, allowed host names and a health check.
- **Answers as data**: every tool publishes the shape of its answer and returns `structuredContent`.
- **Guidance**: the assistant is told when to use which tool, and errors say how to put them right. Four ready-made prompts.
- **Sets**: `--only telco`, `bank`, `office` or `shop` loads the tools for one kind of work.
- Every input has a size limit, and `check_bangla` returns the first 100 problems and the total.

In the text answers, `sort_bangla` now gives `{ items }`, and `bd_district` gives `{ district }`, `{ districts }` or `{ divisions }`. JSON has no line breaks any more.
