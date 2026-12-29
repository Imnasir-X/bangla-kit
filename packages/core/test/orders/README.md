# Order messages for measuring

Messages that customers might send to a shop, each with the right answer.

| File              | Messages | What it is                                                             |
| ----------------- | -------: | ---------------------------------------------------------------------- |
| `tuning.json`     |       70 | The rules were written against these                                   |
| `held-out.json`   |       99 | Written and committed before the reader existed                        |
| `held-out-2.json` |       45 | Harder ones, committed before the mistakes of the first set were fixed |
| `held-out-3.json` |       50 | Committed before the mistakes of the second set were fixed             |
| `held-out-4.json` |      101 | The largest, committed before any change after its first run           |

A held-out set is fair only once, on its first run. Those scores are in [docs/orders.md](../../../../docs/orders.md). To
measure a change fairly, write new messages first, with `score.ts` to judge them.

The same AI model wrote the messages and the rules, so this is weaker than a test set from somebody else.
No real person wrote any of them. The names are common Bangladeshi names put together at random, and the phone numbers
follow one invented pattern (01X0000NNNN). No Bangla speaker has checked them yet, and no real shop's inbox was used.

The wording and the layout follow what shops and order bots show in public: forms with নাম, ঠিকানা, মোবাইল; one line per
detail; and one long Banglish sentence.

| Key   | Meaning                                                                            |
| ----- | ---------------------------------------------------------------------------------- |
| `n`   | Name                                                                               |
| `p`   | Phone                                                                              |
| `d`   | District                                                                           |
| `a`   | Upazila, thana or city area. A slash joins answers that are all accepted           |
| `r`   | Words that must be in the address                                                  |
| `g`   | Words that must be in the product                                                  |
| `t`   | Amount to collect                                                                  |
| `ask` | Fields that the message leaves unclear, so the reader must not say that it is sure |

A key that is left out means that the message does not say it.
