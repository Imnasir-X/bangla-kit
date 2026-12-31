# Factory mode: what a factory owner said, as entries

The owner of a small garment factory says one line into a phone, and a speech recogniser writes it down with mistakes.
`readFactory` turns that text into entries: who, how much, how many. When something is not clear, it asks.

```ts
import { readFactory } from "bangla-kit/factory";

const workers = [
  { id: "w1", name: "মোঃ রহিম উদ্দিন" },
  { id: "w2", name: "শেফালি আক্তার" },
];

const r = readFactory("শেফালিরে দের হাজার টেকা এডভান্স দিছি", { workers });
r.entries[0].kind; // "advance"
r.entries[0].worker; // { id: "w2", name: "শেফালি আক্তার", heard: "শেফালিরে", sure: true, others: [] }
r.entries[0].amount; // { value: 1500, heard: "দের হাজার টেকা", sure: true, fixed: false, others: [] }
r.questions; // []

const q = readFactory("রহিমকে সার্ভে তিন হাজার টাকা দিছি", { workers });
q.sure; // false, because সার্ভে may be a misheard সাড়ে
q.questions[0].text; // "৩,৫০০ টাকা, ঠিক তো?"
```

**[Try it with your own voice or text](https://imnasir-x.github.io/bangla-kit/factory-voice/)** on a phone. Nothing you
type is uploaded.

It works from lists and rules. There is no AI in it, no key and no internet, so the same text always gives the same
answer. It does not listen: use it after any speech recogniser.

## Behind a voice model

Your voice model turns sound into text. `readFactory` stands right after it, and before anything is saved. It takes plain
text, so it works after any model, on a server, in a browser or in a phone app that runs JavaScript.

```ts
import { readFactory } from "bangla-kit/factory";

const workers = [
  { id: "w1", name: "মোঃ রহিম উদ্দিন" },
  { id: "w2", name: "শেফালি আক্তার", aka: ["শেফু"] },
];
const normal = { advance: [200, 10000] }; // from the last few months of this factory

/** Call this with what your voice model wrote: one text, or several texts of the same recording. */
function onSpeech(heard) {
  const { entries, questions, sure } = readFactory(heard, { workers, normal });
  if (sure && !entries.length) return { say: "লেখার কিছু নেই" };
  if (!sure) return { ask: questions[0].text, buttons: questions[0].choices, draft: entries };
  return { confirm: entries }; // show it, and save it after the owner's yes
}

onSpeech("শেফালিরে দের হাজার টেকা এডভান্স দিছি"); // confirm: advance, w2, 1500
onSpeech("শেফালিরে সার্ভে তিন হাজার টাকা দিছি"); // ask: "৩,৫০০ টাকা, ঠিক তো?"
onSpeech("রহিম দুই হাজার চাইছিল, দেই নাই"); // say: nothing to write down
onSpeech(["রহিমকে পাঁচশো টাকা দিছি", "রহিমকে সাতশো টাকা দিছি"]); // ask: "ঠিক কত? ৫০০ টাকা না ৭০০ টাকা?"
```

- **One text is enough.** Give the final text of the recording, and not the half sentences of a live model.
- **Several texts are safer.** Give an array when your model gives more than one guess, or when it hears the same
  recording more than once. It then asks where they differ, so it asks a little more.
- **Give the worker list each time.** Without it no name can be right.
- **Tell the speech model the names too.** Many models take a list of words to listen for. Give yours the first names of
  the workers and a few factory words (পিস, ওভারটাইম, অগ্রিম). In our test with TinyASR and computer voices this gave
  about 9% more lines that were fully right.
- **Show the entry before you save it, always.** On 720 recordings by computer voices, with workers and lines that were
  new to it, TinyASR and factory mode together got 268 fully right, asked about 399 and were wrong without a question
  on 53.
- **Don't clean machine noise away first.** Two noise filters made TinyASR hear worse in the same test. A filter that
  keeps one known voice helped when another person talked at the same time.
- **Put an answer back** by changing the field that `entry` and `about` in the question name, for example
  `entries[0].amount.value = choice.value`.

## What it reads

| Kind       | Said                                    | You get                      |
| ---------- | --------------------------------------- | ---------------------------- |
| `advance`  | জসিমরে দুই হাজার টাকা হাওলাত দিছি       | Worker, 2000                 |
| `wage`     | শেফালির বেতন সাড়ে আট হাজার দিয়ে দিলাম | Worker, 8500                 |
| `paid`     | রহিমকে পাঁচশো টাকা দিলাম                | Worker, 500, no reason said  |
| `pieces`   | রহিম দুইশো পিস কলার করছে, পাঁচ টাকা করে | Worker, 200, rate 5          |
| `overtime` | জসিম আড়াই ঘণ্টা ওভারটাইম করছে          | Worker, 2.5 hours            |
| `absent`   | জসিম আজকে আসে নাই                       | Worker                       |
| `present`  | সবাই আসছে জসিম বাদে                     | Everyone, and জসিম as absent |
| `expense`  | সুতা কিনছি বারোশো টাকার                 | 1200, for সুতা               |
| `received` | পার্টি পঞ্চাশ হাজার টাকা দিছে           | 50000                        |

It knows about 7,000 spellings of regional and everyday words, for ten areas: Chattogram, Noakhali, Cumilla, Sylhet,
Mymensingh, Barishal, Faridpur, Khulna, Rangpur, and Rajshahi with Pabna. আজকে alone has 15.

## When it asks

Saving a wrong amount is worse than one more question, so these are never sure:

- **A strange word beside the number.** সার্ভে তিন হাজার may be 3,500, and সাতশো আশিক may be 780.
- **Two numbers that sound the same.** ছয় হাজার তিন is 6,003 or 6,300. ষাটশো is a misheard সাতশো. হাসশো is 500 in one
  area and 700 in the next.
- **A lost শো.** Few people pay 33 taka, and তেত্রিশশো is 3,300.
- **A range.** তিন চারশো gives `value: 300, to: 400`.
- **Two workers.** করিম is asked when two workers are called Karim. A name is only ever matched to your list.
- **Not normal.** Pass what is normal in this factory, and an amount outside it is asked about, never changed:
  `readFactory(text, { workers, normal: { advance: [200, 10000] } })`.
- **A word with no place.** If a part of the line may hold a fact that was not understood, `questions` has one about the
  whole line. `unknown` has the words that are on no list.

`questions` is ready to show: a sentence in Bangla, and `choices` for buttons.

The buttons hold what the words may have been, nearest in sound first. `তালামকে তিনশো টাকা দিয়েছি` offers আবুল কালাম when
he is on your list, and `সোচার হাজার` offers 4,250. The same answers are in `worker.others` and in `others` of the number.
They are guesses for the owner to tap, and never sure.

When a line was not understood but holds a worker's name or an amount, `entries` has a draft of it. Every part of a draft
is a question, and `sure` is false. Show it as something to correct, and never save it as it is.

When the line is clear and there is nothing to write down, `entries` is empty and `sure` is true. That is so for money
that was only asked for, promised, planned or is still owed: রহিম দুই হাজার চাইছিল, দেই নাই. When it was not understood,
`sure` is false and `questions` says so.

You can also give it more than one text of the same recording:

- **Two texts**, from two recognisers. Where they differ, it asks: `readFactory([first, second], { workers })`.
- **Three or more texts**, from one recogniser that heard the recording at different speeds, or from several. They vote.
  An answer is sure when more than half of them agree and no other text is sure of something else.

**Money still needs the owner's yes, also when `sure` is true.** Show the entry in full before you save it. The scores
below say why.

## How it was tested

We wrote 2,510 lines with their answers. 660 were used to build it. The other 1,850 were kept apart, and each set is
fair only on its first run, before we looked at its mistakes. These are all the first runs, against version 0.9.0, which
finds numbers with `fromSpeech` and knows no names. Numbers:

| First run                                     | Numbers | Right and sure |    Asked | Wrong, nothing asked | 0.9.0 right | 0.9.0 wrong, nothing said |
| --------------------------------------------- | ------: | -------------: | -------: | -------------------: | ----------: | ------------------------: |
| 600 lines, on the first version               |     626 |      549 (88%) | 70 (11%) |             7 (1.1%) |         47% |                       14% |
| 400 harder lines, after those fixes           |     427 |      351 (82%) | 69 (16%) |             7 (1.6%) |         50% |                       14% |
| 250 lines, after those fixes                  |     246 |      221 (90%) |  21 (9%) |             4 (1.6%) |         63% |                       12% |
| 400 lines, after a second round of fixes      |     423 |      397 (94%) |  25 (6%) |             1 (0.2%) |         65% |                       11% |
| 200 harder lines, after those fixes, the last |     196 |      179 (91%) |  16 (8%) |             1 (0.5%) |         44% |                       21% |

A line holds more than a number: the worker and the kind must be right too, and money that was only promised must be left
out. Whole lines, first runs:

| First run        | Lines | Right, nothing asked |     Asked | Wrong, nothing asked |
| ---------------- | ----: | -------------------: | --------: | -------------------: |
| 600 lines        |   600 |            420 (70%) | 165 (28%) |            15 (2.5%) |
| 400 lines        |   400 |            246 (62%) | 139 (35%) |            15 (3.8%) |
| 250 lines        |   250 |            165 (66%) |  72 (29%) |            13 (5.2%) |
| 400 lines        |   400 |            325 (81%) |  65 (16%) |            10 (2.5%) |
| 200 harder lines |   200 |            128 (64%) |  63 (32%) |             9 (4.5%) |

The sets are not equally hard, so a row is not a step up from the row above it. On the last 600 lines we also ran the
code from before the second round:

| The same 600 lines, first run | Before the second round | After it |
| ----------------------------- | ----------------------: | -------: |
| Right, nothing asked          |                     438 |      453 |
| Asked, and a person would not |                      70 |       65 |
| Wrong, nothing asked          |                      28 |       19 |
| Numbers wrong, nothing asked  |                       2 |        2 |

So on new typed lines the second round took away about a third of the silent mistakes, and few of the questions. Nearly all
of the silent mistakes in these 600 lines are fixed now, and that does not count as a score.

By area, those 600 lines:

| Area               | Lines | Right, nothing asked | Asked | Wrong, nothing asked |
| ------------------ | ----: | -------------------: | ----: | -------------------: |
| Standard Bangla    |   260 |                  189 |    61 |                   10 |
| Dhaka              |   130 |                  101 |    26 |                    3 |
| Chattogram         |    23 |                   18 |     5 |                    0 |
| Noakhali           |    23 |                   20 |     2 |                    1 |
| Cumilla            |    23 |                   16 |     6 |                    1 |
| Sylhet             |    23 |                   18 |     4 |                    1 |
| Mymensingh         |    23 |                   17 |     5 |                    1 |
| Barishal           |    23 |                   18 |     3 |                    2 |
| Faridpur           |    13 |                    8 |     5 |                    0 |
| Khulna             |    23 |                   21 |     2 |                    0 |
| Rangpur            |    23 |                   17 |     6 |                    0 |
| Rajshahi and Pabna |    13 |                   10 |     3 |                    0 |

The lines of one area are too few to rank the areas. The first two runs used a word list that was about 900 rows longer.
Those rows came from datasets whose licence we could not confirm, so they were taken out.

### After a real speech model

Those lines were typed, with the kind of mistakes a recogniser makes. We also spoke the last 600 with two computer
voices, one of them again with sewing floor noise, and a small open model (Vosk Bangla, 2026-02) wrote down what it
heard. That is 1,800 recordings, first run. In the last column the same model heard each recording five times: as it is,
slower, faster, after a short silence, and with a wider search.

|                              | 0.9.0 | Before the second round | One hearing | Five hearings |
| ---------------------------- | ----: | ----------------------: | ----------: | ------------: |
| Numbers right                |   44% |                     38% |         42% |           38% |
| Asked, or no answer          |   40% |                     58% |         55% |           60% |
| Numbers wrong, nothing asked | 15.5% |                    3.3% |        3.6% |          2.3% |
| Whole lines right            |       |                     14% |         17% |           19% |
| Whole lines wrong in silence |       |                    3.9% |        3.3% |          2.9% |

So behind a small model it is safer, and it still asks on about 3 of 4 lines. That is too often for daily use. The model
often lost the word itself: নয় হাজার was written as দুই হাজার, and no rule can see that. On an older set of
recordings, its best guess was fully right in only about 1 of 5 lines that it asked about, so most questions were needed. A better recogniser matters more than more
rules.

**After those runs, the questions got better answers.** We changed nothing about what is sure, and measured how often the
owner can finish a line with taps alone, without typing. These are the 2,200 recordings of lines 8, 9 and 10. Their
scores above were known already, and nobody looked at these lines while making this change. They were
scored a few times, because of small fixes after the first score of 667:

| 2,200 recordings, after the same small model | Before | After |
| -------------------------------------------- | -----: | ----: |
| Right, nothing asked                         |    480 |   480 |
| Asked, and taps alone finish it              |    458 |   685 |
| Wrong, nothing asked                         |     44 |    44 |
| Worker asked, and the right one not offered  |    58% |   29% |
| Number asked, and the right one not offered  |    38% |   21% |

## What this does not show

- **No real owner's voice was used.** The voices were made by a computer, and they speak dialect badly.
- **An AI model wrote the lines and the rules.** No line comes from a real factory, and no speaker of these dialects has
  checked the lines or the word list. About three of four spellings in the list are from our own knowledge and not from
  a source.
- **The lines were not committed before their first run**, so you have our word for the order.

If you speak one of these dialects, a word or a line that comes out wrong is the most useful thing you can send:
[open an issue](https://github.com/Imnasir-X/bangla-kit/issues). Change the names first.

## Where it fails

- Two or three facts with small talk between them. It then asks about the whole line, or misses the worker of the last
  one.
- "Karim made two less than Rahim". It asks.
- A name that was not heard, when the rest of the line is clear. রিনায় was once written as ঋণ আছে.
- Two amounts, when the line does not say plainly which one was paid. It then asks about the other one.
- A name that is one letter away from another name on your list. Give the worker a second name: `{ id, name, aka }`.
- Banglish. Names and digits work, most other words do not.

## The word list

`packages/core/data/dialect-words.tsv` has every spelling with its meaning, areas and where it comes from:

- `own`: written from general knowledge, not from a source.
- `page`: seen on a public page about that dialect. Only the word was taken.
- `wikipedia`: seen on Wikipedia.
- [Vashantor](https://doi.org/10.17632/bj5jgk878b) and [ANCHOLIK-NER](https://zenodo.org/records/17806539): single words
  from two datasets under CC BY 4.0.

After a change, run `node scripts/build-dialect-words.mjs`. The lines and how they are judged are in
[packages/core/test/factory](../packages/core/test/factory).
