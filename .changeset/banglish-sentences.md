---
"bangla-kit-banglish": minor
"bangla-kit": minor
"bangla-kit-mcp": minor
---

Banglish is read by the whole sentence. The new package `bangla-kit-banglish` has a 3.2 MB model that runs offline: "boi pore ghumabo" becomes বই পড়ে ঘুমাবো, and "kajer pore bari jabo" becomes কাজের পরে বাড়ি যাবো. Pass it to `banglishToBangla(text, { model })`. The MCP server uses it by itself. On 6,767 words that other people wrote, 85.9% are right, up from 79.6%. Verb forms such as ঘুমাবো and পাঠাচ্ছি are now in the word list.
