# Banglish to Bangla

`banglishToBangla()` in `bangla-kit/banglish` turns Bangla typed in English letters into Bangla script.

```ts
banglishToBangla("ami tomake bhalobashi").text; // "আমি তোমাকে ভালোবাসি"
```

## How it works

1. Links, emails, `*121#`, codes and English sentences are left as they are.
2. Chat short forms (tk, vai, kmn) and common English words (balance, network) come from two small lists.
3. For any other word it searches 61,000 Bangla words for the one most likely to be written that way. Every letter has
   the ways people write it, each with a cost: ভ is usually bh or v, and sometimes b. A common word wins over a rare one
   when both fit.
4. Endings such as গুলো and টার are tried on the words of the list.
5. A word that still has no match is built letter by letter, and is never marked as sure.

The word list is made from [UNILEX](https://github.com/unicode-org/unilex) by the Unicode Consortium, which comes from
news and other websites. Spoken forms such as করতেছি and খাইছি were added by hand.

## How well it works

It was measured on [Dakshina](https://github.com/google-research-datasets/dakshina), where people wrote Bangla
Wikipedia sentences in English letters. The test part was used once, after the last change
to how words are chosen.

| Test part of Dakshina      | Exactly the expected word | Expected word in `output` or `others` | Marked `sure` | Right when `sure` |
| -------------------------- | ------------------------: | ------------------------------------: | ------------: | ----------------: |
| 3,000 words from sentences |                     78.4% |                                 85.9% |         65.8% |             93.0% |
| 1,500 single words         |                     54.9% |                                 68.8% |         32.2% |             81.8% |

Read these with care:

- Another accepted spelling counts as wrong here, such as দরকারি for দরকারী.
- Single words are harder: many are foreign names, and there is no common-word pattern to help.
- Wikipedia is not chat. On 50 chat messages that we wrote ourselves and kept aside, 208 of 210 words and 48 whole
  messages were right. We know how the tool works, so real chat will score lower. We have not measured it yet.

To measure it again, see `scripts/measure-banglish.mjs`. The data is not in this repository.

## Where it fails

- **One spelling, two words.** pore is পরে or পড়ে, and tar is তার or তাঁর. It does not read the sentence, so it takes
  the more common word, marks it as not sure and lists the other.
- **English and foreign words outside the list.** executive and tonight come out badly. Add yours with `words`.
- **Names.** Common ones are in the list. Pass the others with `words`.
- **Endings written apart stay apart.** manush ke becomes মানুষ কে, not মানুষকে.
- **Regional speech** other than common Dhaka forms is mostly missing.

Do not send the result to a customer without a person reading it.
