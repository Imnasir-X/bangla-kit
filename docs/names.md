# Matching names in Bangla and English

One person is মোঃ রফিকুল ইসলাম on a birth certificate, MD. RAFIQUL ISLAM on an NID and Mohammad Rafikul
Islam in a bank file. `matchNames` compares two such names and says how close they are and why.

```ts
import { matchNames } from "bangla-kit";

matchNames("মোঃ রফিকুল ইসলাম", "Mohammad Rafiqul Islam").verdict; // "match", score 99
matchNames("এ কে এম ফজলুল হক", "A.K.M. Fazlul Haque").verdict; // "match", score 99
matchNames("নাসির উদ্দিন", "Nazir Uddin").verdict; // "review", score 90
matchNames("রহিমা খাতুন", "Salma Khatun").verdict; // "different", score 33
```

It runs on your own computer, needs no API and gives the same answer every time. The JavaScript,
Python, PHP and Java versions give the same scores.

## What it is for, and what it is not for

It puts pairs of records in order so that a person can check the likely ones first. It does not decide
who someone is.

- **Two people can share a name.** Nothing can tell two different people called Md. Rafiqul Islam
  apart by name. Compare a date of birth, a phone number or an ID number as well.
- **The score is not a probability.** 90 does not mean 90% sure.
- **Do not accept or refuse anyone on this alone.** That includes loans, accounts, benefits, exams and
  sanctions lists.

## The three answers

| Verdict     | Meaning                                                                             |
| ----------- | ----------------------------------------------------------------------------------- |
| `match`     | Both sides are spellings of one name. The score is 88 or more, with enough to go on |
| `review`    | Close, but a person should look. Also used when a surname is on one side only       |
| `different` | The score is below 70                                                               |

You can move both limits: `matchNames(a, b, { match: 95, review: 80 })`.

Every answer lists its reasons:

| Reason            | Example                                                           |
| ----------------- | ----------------------------------------------------------------- |
| `spelling`        | রহিম and Raheem, মোঃ and Mohammad                                 |
| `similar`         | নাসির and Nazir: close, but these can be two names                |
| `initial`         | এ and Abdur                                                       |
| `joined`          | নুর উদ্দিন and Nuruddin                                           |
| `order`           | আব্দুর রহমান and Rahman Abdur                                     |
| `missing`         | Khan is only on one side                                          |
| `prefix-conflict` | মোঃ on one side and Mst. on the other: a man's and a woman's name |
| `late`            | One side says the person has died (Late, মৃত, মরহুম)              |

## How well it works

It was measured on names of people from Bangladesh in [Wikidata](https://www.wikidata.org) (CC0) that
have both a Bangla and an English label. Half of the names were used while building it. The other half
was kept aside and gave these numbers:

| 3,886 pairs that are the same person |  Share |
| ------------------------------------ | -----: |
| match                                | 89.66% |
| review                               |  8.31% |
| different (missed)                   |  2.03% |

| Pairs that are different people           | match | review |
| ----------------------------------------- | ----: | -----: |
| 20,000 random pairs                       | 0.01% |  0.03% |
| 13,934 pairs that share at least one word | 1.55% |  4.92% |

Read these with care:

- In the last row, nearly all the matches are people who really do have the same name.
- Wikidata lists well-known people, whose spelling is more settled than in an ordinary customer file.
  Expect lower numbers on data with typing mistakes. Test on a sample of your own records first.
- Names of smaller communities, such as Christian, Chakma or Santal names, were not measured separately.

## Where it fails

- **European names that are not written as they sound.** মাইকেল and Michael do not match.
- **Nicknames.** A ডাকনাম is not linked to the formal name.
- **Different names that sound alike** go to `review`, as they should, so expect to look at them.
- **A changed surname**, for example after marriage, gives `review` or `different`.

If you find a pair that is wrong,
[open an issue](https://github.com/Imnasir-X/bangla-kit/issues/new). Do not post a real person's
details: change the name so that the same problem remains.

## A whole list

Comparing every record with every other gets slow: 10,000 records make 50 million pairs.
`findNamePairs` first groups names that could match, and compares only inside a group.

```ts
import { findNamePairs, explainNameMatch } from "bangla-kit";

const names = ["মোঃ রহিম উদ্দিন", "সালমা খাতুন", "Md. Raheem Uddin"];
for (const { a, b, match } of findNamePairs(names)) {
  console.log(names[a], names[b], match.score, explainNameMatch(match));
}
```

Pass a second list to compare two lists. To do the grouping in your own database, store the keys from
`nameKeys(name)` beside each record and join on them. In the held-out half, 99.56% of the true pairs
shared a key. The ones that do not share a key, such as নাসির and Nazir, are never compared, so
`matchNames` can say `review` for a pair that `findNamePairs` does not list.

Without writing code:

```bash
npx bangla-kit names customers.csv --column name --same dob --out pairs.csv
```

`--same dob` compares only records with an equal date of birth. That is the best way to remove people
who only share a name. There is also a [web page](https://imnasir-x.github.io/bangla-kit/name-match/)
for lists that you can paste. Neither one uploads anything.

In a browser on a small cloud machine, comparing two lists of 5,000 real names took about 8 seconds.

## Credits

Accuracy was measured with data from Wikidata, released under CC0. The names are not included in this
repository or in any package.
