---
"bangla-kit": minor
"bangla-kit-mcp": minor
---

`bangla-kit-mcp` gains a `verify_amount` tool that checks a figure against Bangla amount words and
returns `match`, `mismatch` or `unreadable` with the expected words. The MCP version now comes from
`package.json`, the package declares `mcpName` for registry listing, and there is a
`bangla-amount-check` skill for invoice and cheque checking.
