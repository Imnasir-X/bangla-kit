# Banglish to Bangla

`banglishToBangla()` in `bangla-kit/banglish` turns Bangla typed in English letters into Bangla script.

```ts
banglishToBangla("ami tomake bhalobashi").text; // "আমি তোমাকে ভালোবাসি"
```

## Reading whole sentences

One Banglish spelling can stand for two words. The package `bangla-kit-banglish` adds a model that chooses by the
words around it:

```ts
import { banglishToBangla } from "bangla-kit/banglish";
import { loadBanglish } from "bangla-kit-banglish";

const model = await loadBanglish(); // once, about a third of a second
banglishToBangla("ami boi pore ghumabo", { model }).text; // "আমি বই পড়ে ঘুমাবো" (read)
banglishToBangla("kajer pore bari jabo", { model }).text; // "কাজের পরে বাড়ি যাবো" (after)
```

The model is a 4.5 MB file. It runs on your own computer or in the browser, with no internet, no key and no cost. In
a browser, put `model.bin.gz` on your site and pass its address: `loadBanglish("/model.bin.gz")`. It is a separate
package because of its size and because its data is under CC BY-SA 4.0, not MIT. The MCP server uses it by itself.

## How it works

1. Links, emails, `*121#`, codes and English sentences are left as they are.
2. Chat short forms (tk, vai, kmn) and common English words (balance, network) come from two small lists.
3. For any other word it searches 61,000 Bangla words for the one most likely to be written that way. Every letter has
   the ways people write it, each with a cost: ভ is usually bh or v, and sometimes b. A common word wins over a rare one
   when both fit.
4. Endings such as গুলো and টার are tried on the words of the list.
5. A word that still has no match is built letter by letter, and is never marked as sure.

With the model, more things change:

- It searches 240,000 words, by how 94,000 written examples spell each letter next to its neighbours.
- It knows 12,400 English words by how they sound, so tiger is টাইগার and cute is কিউট, not টিজের and ছুটে.
- Letters that are said one by one can be written that way: dps is ডিপিএস.
- An ending can go on a word that the list does not have with it: driverta is ড্রাইভারটা.
- It takes the sentence whose words follow each other best, going by counts of word pairs and triples in 4.6 million
  sentences: Bangla Wikipedia, sentences that people gave to Common Voice, and spoken requests. The last two count 12
  times, because they are closer to how people talk.

The list in step 3 still has a say, because it knows spoken Bangla. The model is made of counts, not a neural network,
so the same text always gives the same answer.

The word list is made from [UNILEX](https://github.com/unicode-org/unilex) by the Unicode Consortium, which comes from
news and other websites. Spoken forms such as করতেছি and খাইছি were added by hand.

## How well it works

### Written Bangla

It was measured on [Dakshina](https://github.com/google-research-datasets/dakshina), where people wrote Bangla
Wikipedia sentences in English letters. Every setting was chosen on the practice part, never on the test part.
Sentences of the test part were left out of what the model learned from.

| Test part of Dakshina                           | Exactly the expected word | Expected word in `output` or `others` | Marked `sure` | Right when `sure` |
| ----------------------------------------------- | ------------------------: | ------------------------------------: | ------------: | ----------------: |
| 600 sentences (6,767 words), **with the model** |                 **87.5%** |                                 94.3% |         78.8% |             94.7% |
| The same sentences, without it                  |                     79.8% |                                 86.6% |         66.7% |             94.3% |
| 1,500 single words, without it                  |                     55.1% |                                 68.9% |         32.3% |             81.8% |

Read these with care:

- Another accepted spelling counts as wrong here, such as দরকারি for দরকারী.
- Single words are harder: many are foreign names, and there is no common-word pattern to help.
- This test part has been scored three times: for the first version of the model, for this one, and again after a small
  repair. No setting was chosen by it.
- A large AI model is still better at this. On 20 of these sentences (154 words), the converter got 124 words right
  without the model and 138 with it. Two large AI models got between 141 and 146. Use
  this one when it must be free, fast, private, offline, or the same every time.

### Chat

There are 450 chat messages in `packages/banglish/test/chat`: to shops, banks and telecom companies, between friends, and
comments under posts. Half of them were used to choose settings and to add missing words. This is the other half:

| 225 messages (1,993 words) | Right words | Messages without a mistake |
| -------------------------- | ----------: | -------------------------: |
| **With the model**         |   **96.3%** |                    **161** |
| Without it                 |       90.7% |                        104 |

**An AI model wrote these messages, not real people**, and no native speaker has checked them. It did not know how the
converter works. Real messages have more typing mistakes and more regional speech, so expect a lower score. If you can
share anonymous real messages, please open an issue.

To measure again, see `scripts/measure-banglish.mjs` and `scripts/measure-chat.mjs`. Dakshina is not in this repository.

## Where it fails

- **One spelling, two words.** pore is পরে or পড়ে, and tar is তার or তাঁর. Without the model it takes the more common
  word, marks it as not sure and lists the other. With the model it goes by the two words on each side, so it misses
  a hint that is further away.
- **English and foreign words outside the list.** Without the model many come out badly. With it, rare ones do. Add
  yours with `words`.
- **Names.** Common ones are in the list. Pass the others with `words`.
- **Endings written apart stay apart.** manush ke becomes মানুষ কে, not মানুষকে.
- **Regional speech** other than common Dhaka forms is mostly missing.

Do not send the result to a customer without a person reading it.
