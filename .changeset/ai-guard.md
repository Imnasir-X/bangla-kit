---
"bangla-kit": minor
---

New `bangla-kit/guard`, for using an AI on Bangla or English text. `hideDetails()` replaces phone, NID, card, account and other private numbers with labels such as [PHONE_1] before the AI sees them, `restoreDetails()` puts them back, and `checkAnswer()` finds amounts, dates and percentages in the answer that are not in the source, also when they are written in Bangla words.
