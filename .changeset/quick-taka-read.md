---
"bangla-kit": minor
---

`fromWords` now reads cheque-style taka and poisha amounts: `<taka words> টাকা <poisha words> পয়সা [মাত্র]`, poisha on their own, and an optional এবং or ও between the two parts. Money comes back with two decimal places, so 1250 taka 5 poisha is `"1250.05"`. It throws `SyntaxError` for poisha above 99, words after পয়সা, two টাকা markers, or দশমিক mixed with পয়সা.
