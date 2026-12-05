---
name: bangla-amount-check
description: Check that Bangla taka amounts in words match the figures on an invoice, cheque or bill.
---

1. List every place with both a figure and Bangla words.
2. Call `verify_amount` for each pair. Copy the text exactly. Do not correct it first.
3. Report each pair as match, mismatch or unreadable. For a mismatch show the expected words.
4. If a figure has no words or you are unsure of the pair, say so. Do not guess.
5. Never edit the document unless asked.
