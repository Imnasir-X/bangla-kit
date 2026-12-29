# Order messages for measuring

`held-out.json` has 99 messages that customers might send to a shop, each with the right answer. `tuning.json` has the
messages that the rules were written against.

The held-out messages were written and committed before the reader existed, and no rule may be added because of one of
them. The same AI model wrote the messages and, later, the rules, so this is weaker than a test set from somebody else.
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
