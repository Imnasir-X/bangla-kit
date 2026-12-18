---
"bangla-kit": minor
"bangla-kit-mcp": minor
---

SMS counter. New in `bangla-kit`: `smsInfo` counts SMS segments the standard way (GSM-7 160/153, UCS-2 70/67, emoji as two units, extension characters never split), lists the characters that force Unicode, and works out the exact cost for any number of recipients. Limits can be overridden for gateways that count differently. New MCP tool: `sms_info`.
