---
"bangla-kit": minor
"bangla-kit-mcp": minor
---

Text health check. New in `bangla-kit`: `checkBangla` and `normalizeBangla` (find and repair invisible characters, misplaced joiners, vowel signs in PDF order, mixed ড় forms, old khanda-ta, mixed digits and look-alike characters, with exact positions), `banglaSearchKey` (with a `loose` mode) for searching and de-duplication, `compareBangla` and `banglaSortKey` for Bangla dictionary order that does not depend on the ICU version, and `splitGraphemes`, `graphemeLength` and `truncateText` that keep conjuncts, vowel signs and emoji whole. New MCP tools: `check_bangla`, `normalize_bangla`, `bangla_search_key` and `sort_bangla`.
