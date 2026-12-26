---
"bangla-kit": patch
"bangla-kit-mcp": patch
---

`checkAnswer` and `check_answer` no longer warn about a right date that is written another way: ১৫ জানুয়ারির মধ্যে, ১৫ তারিখের মধ্যে, জানুয়ারির ১৫ তারিখ, ২০২৭ সালের ১৫ জানুয়ারি, ৫ থেকে ৯ জানুয়ারি, 15-Jan-2027, by the 15th. They now find a wrong date in words, such as ষোলো জানুয়ারি.

`readFigures` gives "---15" for a day with no month and "2026-12" for a month with no day. "15 January 2050 taka" is a date and an amount, and "5 marks" is not 5 March. A text of 100,000 empty lines took five seconds, and now a fraction of one.
