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

The model is a 3.2 MB file. It runs on your own computer or in the browser, with no internet, no key and no cost. In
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

With the model, two things change. It searches 160,000 words, by how 94,000 written examples spell each letter
next to its neighbours. Then it takes the sentence whose words follow each other best, going by counts of word pairs
and triples in 900,000 sentences of Bangla Wikipedia. The list in step 3 still has a say, because it knows spoken
Bangla and Wikipedia does not. It is made of counts, not a neural network, so the same text always gives the same answer.

The word list is made from [UNILEX](https://github.com/unicode-org/unilex) by the Unicode Consortium, which comes from
news and other websites. Spoken forms such as করতেছি and খাইছি were added by hand.

## How well it works

It was measured on [Dakshina](https://github.com/google-research-datasets/dakshina), where people wrote Bangla
Wikipedia sentences in English letters. Every setting was chosen on the practice part, never on the test part.
Sentences of the test part were left out of what the model learned from.

| Test part of Dakshina                           | Exactly the expected word | Expected word in `output` or `others` | Marked `sure` | Right when `sure` |
| ----------------------------------------------- | ------------------------: | ------------------------------------: | ------------: | ----------------: |
| 600 sentences (6,767 words), **with the model** |                 **85.9%** |                                 93.2% |         80.7% |             94.2% |
| The same sentences, without it                  |                     79.6% |                                 86.5% |         66.4% |             94.3% |
| 1,500 single words, without it                  |                     55.1% |                                 68.9% |         32.3% |             81.8% |

Read these with care:

- Another accepted spelling counts as wrong here, such as দরকারি for দরকারী.
- Single words are harder: many are foreign names, and there is no common-word pattern to help.
- Wikipedia is not chat. On 100 chat messages that we wrote ourselves, 97 whole messages were right without the
  model and 96 with it, so the model does not help there and does not hurt much. Its settings were chosen while
  looking at these messages, and we know how the tool works, so real chat will score lower. We have not measured it yet.
- A large AI model is still better at this. On 20 of these sentences (154 words), the converter got 124 words right
  without the model and 136 with it. Two large AI models got between 141 and 146. Use
  this one when it must be free, fast, private, offline, or the same every time.

To measure it again, see `scripts/measure-banglish.mjs`. The data is not in this repository.

## Where it fails

- **One spelling, two words.** pore is পরে or পড়ে, and tar is তার or তাঁর. Without the model it takes the more common
  word, marks it as not sure and lists the other. With the model it goes by the two words on each side, so it misses
  a hint that is further away.
- **English and foreign words outside the list.** Many come out badly. Add yours with `words`.
- **Names.** Common ones are in the list. Pass the others with `words`.
- **Endings written apart stay apart.** manush ke becomes মানুষ কে, not মানুষকে.
- **Regional speech** other than common Dhaka forms is mostly missing.

Do not send the result to a customer without a person reading it.
