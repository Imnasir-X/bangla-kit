# The voice layer

`bangla-kit/voice` sits between speech and your system. A speech recogniser gives words. `fromSpeech()` finds the exact
values in them. `toSpeech()` does the opposite, for a text that a voice reads aloud.

```ts
import { fromSpeech, toSpeech } from "bangla-kit/voice";

fromSpeech("রহিমকে দেড় হাজার টাকা পাঠাও আগামী রবিবার বিকাল চারটায়").values;
// money "1500", date "2026-12-27", time "16:00"

toSpeech("বিল ৳১,২৫০, শেষ তারিখ 16/12/2026");
// "বিল এক হাজার দুইশো পঞ্চাশ টাকা, শেষ তারিখ ষোলোই ডিসেম্বর দুই হাজার ছাব্বিশ"
```

It does not listen and it does not make sound. Use it with any speech recognition and any Bangla voice. It uses no AI and
no internet, so the same words always give the same answer.

## What it reads

| Kind                  | Said                                                              | Value               |
| --------------------- | ----------------------------------------------------------------- | ------------------- |
| money                 | দেড় হাজার টাকা, সোয়া লাখ টাকা, বারো টাকা পঞ্চাশ পয়সা           | 1500, 125000, 12.50 |
| a range               | চার পাঁচ হাজার টাকা                                               | value 4000, to 5000 |
| phone                 | শূন্য এক সাত ডাবল এক বাইশ তেত্রিশ চুয়াল্লিশ, or জিরো ওয়ান সেভেন | 01711223344         |
| code                  | ওটিপি চার পাঁচ ছয় সাত                                            | 4567                |
| date                  | ষোলোই ডিসেম্বর, পয়লা বৈশাখ, আগামী রবিবার, তিন দিন পরে            | YYYY-MM-DD          |
| time                  | সাড়ে দশটা, পৌনে একটা, চারটা বাজতে দশ মিনিট                       | 24-hour HH:MM       |
| percent, year, number | পনেরো শতাংশ, উনিশশো একাত্তর সাল, পাঁচ জিবি                        | 15, 1971, 5         |

## When it is not sure

Check `sure` before you act. When it is false, ask the person, and offer what is in `others`.

- কাল is tomorrow or yesterday, and পরশু is two days either way.
- এক লাখ বিশ is 1,00,020, but many people say it for 1,20,000.
- চারটায় with no সকাল or বিকাল is one of two times.
- একুশে ফেব্রুয়ারি with no year is the next one or the last one.
- আজ রাত একটায় is already tomorrow on a calendar.
- দের হাজার, সারে তিন হাজার and সাত হাজার আষ্টশো have a misheard word beside the number. The likely amount is in `others`.

কয়েক হাজার টাকা and হাজার হাজার টাকা give no value, because no exact amount was said.

## How it was tested

- **80 new sentences.** We wrote them with their answers before running the reader on them. The first score was 75
  sentences fully right, 82 of 87 values, and 69 of 71 values right when it was sure. The five misses are now fixed, so
  the same list passes today and is no longer a fair score.
- **Spoken and read back.** Every minute of the day, every day from 1900 to 2099, and 80,000 amounts and phone numbers
  went through `toSpeech()` and back through `fromSpeech()` with the same value. A smaller run is part of the tests.
- **Real text.** We ran it on 20,000 Wikipedia sentences and read samples of what it found. That is how we learned that
  বারবার is not twelve times and দুই মেয়ে is not 2 May.

We made the sentences ourselves, and nobody has tested it on recorded calls yet. A real recogniser also mishears words,
and this cannot repair that. For the owner of a garment factory, [factory mode](factory.md) does more of it.

## Where it fails

- It is for people talking to a system, not for articles. In a story, তিন বছর পর does not count from today.
- কাল for "black" or "era" is read as a day, though never as sure.
- Dhaka forms and standard Bangla are covered. Regional number words are mostly not.
- It does not know who gets the money or what the person wants. Names and intent are up to your system.

Never move money on the result alone. Show the amount and the number, and let the person confirm.
