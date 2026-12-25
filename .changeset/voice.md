---
"bangla-kit": minor
"bangla-kit-mcp": minor
---

New `bangla-kit/voice`. `fromSpeech()` finds exact amounts, phone numbers, dates, times, codes and percentages in spoken Bangla: দেড় হাজার টাকা is 1500. When words can mean two things, such as কাল, it says so and gives the choices. `toSpeech()` writes the figures in a text the way a voice should say them. New MCP tools: `read_spoken_bangla` and `write_for_speech`.

`fromWords()` and `parseAmount()` now read সাড়ে, সোয়া, পৌনে, দেড় and আড়াই.

`readFigures()` and `checkAnswer()` no longer read কয়েক হাজার, হাজার হাজার or বার বার as exact numbers, and they read দেড়শো and সোয়া লাখ.
