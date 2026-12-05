---
"bangla-kit": minor
"bangla-kit-mcp": patch
---

Input fixes across the core:

- `cleanText` keeps the pipes in Markdown tables instead of turning them into dari.
- Numeric strings accept commas only as Western `1,234,567` or lakh `12,34,567` grouping.
- `toBanglaDate` accepts only `YYYY-MM-DD` or an ISO date and time. A datetime without an offset is Bangladesh wall time; `Z` and explicit offsets convert as an instant.
- `toWords` rounds long JavaScript decimals to 10 places by default, with a new `maxFractionDigits` option. `to_words` exposes it.
- `toDateOrdinal(32)` now throws `RangeError`.
