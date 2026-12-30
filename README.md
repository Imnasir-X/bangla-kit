# bangla-kit

> ভাই, amar order ta confirm koren. 2 ta kalo panjabi, 1250 tk

People in Bangladesh write like this every day, with Bangla, Banglish and English in one message. Most software can't read it. Bangla Kit can.

It is for anyone who builds software for Bangladesh or runs a business there. It turns customer messages into orders, matches names written in Bangla and in English letters, checks phone numbers and NIDs, writes taka in words, cuts the cost of SMS and converts old Bijoy files. It is free and open source. It runs on your own computer with no account and no API key.

| You are                                        | Start here                                                                                                                                                                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A developer                                    | `npm install bangla-kit`, or [Python, PHP and Java](#install). **[Try every function live](https://imnasir-x.github.io/bangla-kit/functions/)**                                                                                              |
| Building a voice assistant, call centre or IVR | **[The voice layer](https://imnasir-x.github.io/bangla-kit/voice/)**: দেড় হাজার টাকা becomes 1500, and ৳১,২৫০ becomes words to read aloud                                                                                                   |
| Working with chat, comments or search          | **[Banglish to Bangla](https://imnasir-x.github.io/bangla-kit/banglish/)**: taka kete nise becomes টাকা কেটে নিছে                                                                                                                            |
| A business with customers in Bangladesh        | **[SMS campaign checker](https://imnasir-x.github.io/bangla-kit/sms-campaign/)**, **[complaint reader](https://imnasir-x.github.io/bangla-kit/customer-voice/)** and **[name matching](https://imnasir-x.github.io/bangla-kit/name-match/)** |
| A shop that sells on Facebook                  | **[Order reader](https://imnasir-x.github.io/bangla-kit/order-reader/)**: paste a customer's message, get the name, phone, address and amount for the courier                                                                                |
| Using an AI assistant                          | The [MCP server](packages/mcp), so it calls exact code instead of guessing at Bangla numbers                                                                                                                                                 |
| A computer or online application shop          | **[BanglaDesk](https://imnasir-x.github.io/bangla-kit/application-desk/)**: check papers, exact age, photo size, receipts, Bijoy files. In Bangla, and it works without internet                                                             |

Nothing you type or open on the website is uploaded. All tools: **[imnasir-x.github.io/bangla-kit](https://imnasir-x.github.io/bangla-kit/)**

![The Bijoy converter turning old text into Unicode, and the SMS calculator halving the cost of a message](docs/demo.gif)

[![npm](https://img.shields.io/npm/v/bangla-kit.svg)](https://www.npmjs.com/package/bangla-kit)
[![CI](https://github.com/Imnasir-X/bangla-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/Imnasir-X/bangla-kit/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](#tests)
[![bundle size](https://img.shields.io/bundlephobia/minzip/bangla-kit)](https://bundlephobia.com/package/bangla-kit)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![M8ven Verified](https://m8ven.ai/badge/mcp/imnasir-x-bangla-kit-kjr43z?variant=verified&v=0747e66bfe01e648472bee0da5a5f9f5)](https://m8ven.ai/mcp/imnasir-x-bangla-kit-kjr43z?s=readme)

| Package                                    | What it is                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| [`bangla-kit`](packages/core)              | Zero-dependency, fully typed core library (ESM and CJS)                                   |
| `bangla-kit/zod`                           | Ready-made Zod schemas for Bangladeshi form fields                                        |
| `bangla-kit/voice`                         | Spoken Bangla to exact amounts, dates and phone numbers, and figures to words for a voice |
| `bangla-kit/banglish`                      | Turn Bangla typed in English letters into Bangla script                                   |
| `bangla-kit/office`                        | Convert Bijoy Word, Excel and PowerPoint files                                            |
| `bangla-kit/campaign`                      | Check the cost and the numbers of an SMS list                                             |
| `bangla-kit/messages`                      | Read customer messages in Bangla, Banglish and English                                    |
| `bangla-kit/orders`                        | Read name, phone, address, product and amount out of an order message                     |
| `bangla-kit/factory`                       | Turn what a garment factory owner said into wages, pieces, advances and attendance        |
| `bangla-kit/guard`                         | Hide private details from an AI, and check its figures                                    |
| `bangla-kit/exam`                          | Mark short exam answers in any school subject, and balance reactions                      |
| `bangla-kit/papers`                        | Compare names and birth dates across a person's papers, and exact age on a date           |
| `bangla-kit/upazilas`                      | The 503 upazilas, in Bangla and English, by district                                      |
| [`bangla-kit-banglish`](packages/banglish) | Model that reads whole Banglish sentences, 4.5 MB, optional                               |
| [`bangla-kit-mcp`](packages/mcp)           | MCP server with 47 tools                                                                  |
| [Python](packages/python)                  | Names, SMS, Bijoy files, numbers, taka, phone, NID                                        |
| [PHP](packages/php)                        | The same                                                                                  |
| [Java](packages/java)                      | The same                                                                                  |

All four languages pass the same test cases, so a Laravel site, a Java bank system and a Python script get the same answer.

## Install

```bash
npm install bangla-kit
```

The Python and PHP versions are not on PyPI or Packagist yet. Until then, install them from GitHub:

```bash
pip install "git+https://github.com/Imnasir-X/bangla-kit#subdirectory=packages/python"
```

```bash
composer config repositories.bangla-kit vcs https://github.com/Imnasir-X/bangla-kit
composer require bangla-kit/bangla-kit:dev-main
```

For Java, see [packages/java](packages/java). The Python, PHP and Java versions share one version number, which is
separate from the JavaScript one.

## Examples

```ts
import { toWords, toTaka, formatLakh, toBanglaDate } from "bangla-kit";

toWords(1250000); // "বারো লক্ষ পঞ্চাশ হাজার"
toTaka(1250.5); // "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র"
formatLakh(123456789, { digits: "bn" }); // "১২,৩৪,৫৬,৭৮৯"
toBanglaDate("2026-11-07").formatted; // "২২ কার্তিক ১৪৩৩"
```

### Dates, times and amounts

```ts
import {
  fromBanglaDate,
  formatGregorianDate,
  formatTime,
  relativeTime,
  compactNumber,
  parseAmount,
} from "bangla-kit";

fromBanglaDate("১ বৈশাখ ১৪৩৩").iso; // "2026-04-14"
formatGregorianDate("2026-12-16", { weekday: true }); // "বুধবার, ১৬ ডিসেম্বর ২০২৬"
formatTime("16:30"); // "বিকাল ৪:৩০"
formatTime("07:00", { style: "words" }); // "সকাল ৭টা"
relativeTime(Date.now() - 3 * 3600_000); // "৩ ঘণ্টা আগে"
compactNumber(12500000); // "১.৩ কোটি"
parseAmount("১২ লাখ ৫০ হাজার টাকা").value; // "1250000"
parseAmount("Tk 1.5 crore").number; // 15000000
```

### Text health check, search and sorting

```ts
import {
  checkBangla,
  normalizeBangla,
  banglaSearchKey,
  compareBangla,
  graphemeLength,
} from "bangla-kit";

checkBangla("বা\u200Bংলা").issues[0]; // { code: "INVISIBLE_CHAR", index: 2, fix: "", ... }
normalizeBangla("র্যাব\u200B বাড়ি"); // "র‍্যাব বাড়ি"  (invisible space gone, র‍্য restored)
banglaSearchKey("বাড়ি\u200B") === banglaSearchKey("বাড়ি"); // true, for search and de-duplication
banglaSearchKey("শ্রেণী", { loose: true }) === banglaSearchKey("শ্রেণি", { loose: true }); // true
["কৌ", "কা", "কখন", "কং"].sort(compareBangla); // ["কং", "কখন", "কা", "কৌ"]
graphemeLength("ক্ষমা"); // 2, while "ক্ষমা".length is 5
```

### The same name in Bangla and English

```ts
import { matchNames, findNamePairs } from "bangla-kit";

matchNames("মোঃ রফিকুল ইসলাম", "Mohammad Rafiqul Islam").verdict; // "match"
matchNames("এ কে এম ফজলুল হক", "A.K.M. Fazlul Haque").verdict; // "match"
matchNames("নাসির উদ্দিন", "Nazir Uddin").verdict; // "review", a person should look
findNamePairs(["মোঃ রহিম উদ্দিন", "সালমা খাতুন", "Md. Raheem Uddin"]); // [{ a: 0, b: 2, match: { score: 98, ... } }]
```

On 3,886 real pairs that were kept aside for testing, 89.7% came out as `match`, 8.3% as `review` and 2.0% were missed. Two people can share a name, so use it to sort records for a person to check, never to decide on its own. [How it was measured, and where it fails](docs/names.md).

### SMS segments and cost

```ts
import { smsInfo, optimizeSms } from "bangla-kit";

smsInfo("আপনার OTP: 1234").segments; // 1 (Bangla needs UCS-2: 70 characters per SMS)
smsInfo("ক".repeat(71)); // { encoding: "UCS-2", segments: 2, perSegment: 67, remaining: 63, ... }
smsInfo("Tk 500 ৳").nonGsmChars; // ["৳"], one character that switches the message to Unicode
smsInfo("ক".repeat(150), { costPerSegment: "0.25", recipients: 1000 }).cost; // "750.00"

// One ৳ or curly quote can double the price of an English message
const plan = optimizeSms(
  "Dear customer, your bill of ৳1,250 is due on 25 December. Please pay before the date. Don’t share your PIN – ever.",
  { costPerSegment: "0.35", recipients: 100000 },
);
plan.before.cost; // "70000.00"
plan.after.cost; // "35000.00"
plan.text; // "Dear customer, your bill of Tk 1,250 is due on 25 December. ... Don't share your PIN - ever."
```

Check a whole list, from Excel or CSV:

```ts
import { readFile } from "node:fs/promises";
import { checkCampaign, readTable } from "bangla-kit/campaign";

const [, ...rows] = await readTable(await readFile("november.xlsx"));
const report = checkCampaign(
  rows.map(([number = "", message = "", date = ""]) => ({ number, message, date })),
  { costPerSegment: { "GSM-7": "0.25", "UCS-2": "0.25" } }, // the rates on your own bill
);
report.cost; // { before, after, saved, savedPercent, byText, byRepeats, ... }
report.groups[0]; // the message template that wastes the most
```

### Read what customers write

People write one complaint in many ways: টাকা কেটে নিছে, taka kete nise, tk kete nilo. This compares words by sound, so they count as one.

```ts
import { readMessages, soundKey, TELCO_PACK } from "bangla-kit/messages";

soundKey("টাকা") === soundKey("taka"); // true

const report = readMessages(["net khub slow", "টাকা কেটে নিছে", "tk kete nilo"], TELCO_PACK);
report.topics[0]; // { id: "money-cut", label: "Money taken from the balance", count: 2, ... }
report.unread; // what it did not understand, for a person to read
```

It uses word lists and rules, not AI. On 98 new messages that we wrote ourselves, it was right 47 of the 49 times it named a problem, and found 47 of 66 problems. It has not been measured on a real operator's messages yet, so check examples before you decide anything. `TELCO_PACK` is only data: a pack for a bank, a shop or a hospital has the same shape.

### Read an order out of a customer's message

```ts
import { readOrder } from "bangla-kit/orders";

const order = readOrder(
  "vai amar nam Rakib Hasan, basa 12 road 5 sector 11 uttara dhaka. number 01700000001. kalo panjabi ta 42 size 1 ta nibo, 1250 tk cash on",
);
order.phone; // { value: "01700000001", sure: true, others: [], ... }
order.area.value; // "Uttara, Dhaka"
order.amount.value; // "1250"

readOrder("Mim, Kaliganj, 0170000001").area.sure; // false, four districts have a Kaliganj
readOrder("Mim, Kaliganj, 0170000001").phone.why; // "It has 10 digits, not 11"
```

Needs `bangla-kit` 0.10 or newer. For shops that sell on Facebook and type every order into a courier's form. On 101 new messages that we wrote ourselves,
no phone number was wrong and 21 of 606 fields were wrong without a warning, most of them addresses. It has not been
measured on a real shop's messages yet. [What it reads, how it was tested, and where it fails](docs/orders.md).

### Turn what a factory owner said into entries

```ts
import { readFactory } from "bangla-kit/factory";

const workers = [{ id: "w2", name: "শেফালি আক্তার" }];
const { entries, questions } = readFactory("শেফালিরে দের হাজার টেকা এডভান্স দিছি", { workers });
entries[0]; // { kind: "advance", worker: { id: "w2", ... }, amount: { value: 1500, sure: true, ... }, ... }
questions; // [], or what to ask the owner before you save it
```

Needs `bangla-kit` 0.10 or newer. For apps where the owner of a small garment factory speaks instead of typing. It repairs misheard and regional number words, matches names only to your own list, and asks when a word beside the number looks wrong. On the last 600 lines that we wrote ourselves and kept apart, 576 of 619 numbers were right, 41 were asked about and 2 were wrong without a question. Whole lines: 453 right, 128 asked about and 19 wrong without a question. Behind a small speech model it asked on 3 of 4 lines. It has not been tested on real owners' voices yet. [What it reads, how it was tested, and where it fails](docs/factory.md).

### Use an AI without giving away private details

```ts
import { hideDetails, restoreDetails, checkAnswer } from "bangla-kit/guard";

const message = "আমার নম্বর ০১৭১২৩৪৫৬৭৮, বিল ৳১,২৫০";
const safe = hideDetails(message);
safe.text; // "আমার নম্বর [PHONE_1], বিল ৳১,২৫০", which is what the AI gets

const answer = "বিল এক হাজার পাঁচশত টাকা, [PHONE_1] নম্বরে জানানো হবে"; // from any AI
restoreDetails(answer, safe.found).text; // the real number is back
checkAnswer(message, answer).ok; // false: the bill was 1,250, not 1,500
```

It finds phone, NID, card, account, passport and TIN numbers, emails, OTPs, PINs, passwords, birth dates and transaction IDs, in Bangla or English digits. It does not find addresses, numbers written as words, or names, except those you give in `names`. `checkAnswer` compares figures, not meaning. On 40 new texts that we wrote ourselves, it hid all 32 private numbers and one version number that was not private. On 32 new answers, it caught all 16 mistakes. Real text is messier, so do not rely on it alone, and do not treat it as legal compliance.

`optimizeSms` never changes your words, only characters such as ৳, curly quotes and hidden spaces, and it lists every change. The price here is an example: use your own provider's rate, and pass two rates if Bangla and English cost different amounts.

### Voice: spoken Bangla to exact data, and back

```ts
import { fromSpeech, toSpeech } from "bangla-kit/voice";

const { text, values } = fromSpeech("রহিমকে দেড় হাজার টাকা পাঠাও কাল বিকাল চারটায়");
text; // "রহিমকে ১,৫০০ টাকা পাঠাও কাল বিকাল ৪টায়"
values[0]; // { kind: "money", value: "1500", said: "দেড় হাজার টাকা", sure: true, others: [] }
values[1]; // a date with sure: false, because কাল is tomorrow or yesterday

toSpeech("বিল ৳১,২৫০, কল করুন *121#");
// "বিল এক হাজার দুইশো পঞ্চাশ টাকা, কল করুন স্টার এক দুই এক হ্যাশ"
```

For voice assistants, call centres and IVR. Use it with any speech recognition and any Bangla voice: it works on the
words, not the sound. It reads amounts, phone numbers, dates, times, codes and percentages. [What it reads, how it was
tested, and where it fails](docs/voice.md).

### Banglish to Bangla

```ts
import { banglishToBangla } from "bangla-kit/banglish";

banglishToBangla("taka kete nise keno").text; // "টাকা কেটে নিছে কেন"
banglishToBangla("vai net onek slow").text; // "ভাই নেট অনেক স্লো"

const { text, words } = banglishToBangla("ami pore jabo");
text; // "আমি পরে যাবো"
words[1]; // { input: "pore", output: "পরে", sure: false, others: ["পড়ে", ...], index: 4 }
```

One spelling can stand for two words, so each word says whether it is `sure`. Add the model from
`npm install bangla-kit-banglish` (4.5 MB) and it chooses by the whole sentence:

```ts
import { loadBanglish } from "bangla-kit-banglish";

const model = await loadBanglish();
banglishToBangla("ami boi pore ghumabo", { model }).text; // "আমি বই পড়ে ঘুমাবো"
banglishToBangla("kajer pore bari jabo", { model }).text; // "কাজের পরে বাড়ি যাবো"
```

Both run offline, with no key and no cost. On 6,767 words from sentences that other people wrote in Banglish, it gave
exactly the expected word 80% of the time without the model and 86% with it. A large AI model still does better. [How
it was measured, and where it fails](docs/banglish.md).

English sentences, links and codes are left alone. Pass `words` for names and products, and `english: "keep"` to leave
words such as balance in English. The word list is 200 KB when compressed, so it is only loaded if you import it.

### Romanisation and slugs

```ts
import { romanize, slugify } from "bangla-kit";

romanize("আমার সোনার বাংলা"); // "amar sonar bangla"
romanize("কুমিল্লা"); // "Cumilla" (official district spellings)
romanize("বাংলাদেশ", { scheme: "iso" }); // "bāṁlādēśa" (strict, based on ISO 15919)
slugify("আমার সোনার বাংলা"); // "amar-sonar-bangla"
slugify("ঢাকার খবর", { keepBangla: true }); // "ঢাকার-খবর"
slugify("My post", { existing: ["my-post"] }); // "my-post-2"
```

The `simple` scheme follows documented rules for the inherent "o" and is a heuristic: it will misspell some words (আমরা needs a dictionary entry). The `iso` scheme is strict and never guesses.

### Bijoy (SutonnyMJ) to Unicode, and repairing pasted text (beta)

```ts
import { bijoyToUnicode, unicodeToBijoy, detectBanglaEncoding, repairBanglaText } from "bangla-kit";

bijoyToUnicode("Avgvi †mvbvi evsjv"); // "আমার সোনার বাংলা"
unicodeToBijoy("আমার সোনার বাংলা"); // "Avgvi †mvbvi evsjv"
detectBanglaEncoding("Avgvi †mvbvi evsjv"); // { encoding: "bijoy", bijoyScore: 0.333 }
repairBanglaText("evsjv‡`k wkÿv").text; // "বাংলাদেশ শিক্ষা"
```

> **Beta.** The glyph table comes from published open-source converters and has not been checked against the real SutonnyMJ font by this project's maintainer yet. Round trips are tested, but a glyph could still be wrong. See [docs/bijoy.md](docs/bijoy.md) for what is verified and how to help. English words mixed into Bijoy text cannot be told apart in plain text, so do not pass English through `bijoyToUnicode`.

### Whole Bijoy documents (beta)

```bash
npx bangla-kit convert "old files" --out converted --report report.csv
```

This converts every Word, Excel and PowerPoint file in a folder. Only text in a Bijoy font is changed, so English, tables, formulas and pictures stay, and the originals are never touched. The report lists what to check in each file. Old .doc, .xls and .ppt files work when LibreOffice is installed. In code, use `convertOffice` from `bangla-kit/office`. Read an important document against the original before you use it: see [docs/bijoy.md](docs/bijoy.md).

### Land, gold and weight

```ts
import { convertLand, convertGold, convertWeight, formatMeasure, goldPrice } from "bangla-kit";

convertLand(5, "কাঠা", "বর্গফুট").text; // "৩,৬০০ বর্গফুট"
convertLand("২ বিঘা ৫ কাঠা", undefined, "শতক").value; // text with units works too
formatMeasure(1.75, "bigha", { kind: "land", into: ["bigha", "katha"], words: true }).text; // "এক বিঘা পনেরো কাঠা"
convertGold("১ ভরি ৮ আনা", undefined, "gram").value; // "17.496"
goldPrice("১ ভরি ৮ আনা", { pricePerVori: 150000, makingChargePercent: 10, vatPercent: 5 }).total; // "259875.00"
```

**Which profile?** Local unit sizes differ by region, so every result names its profile. Its `verified` is true
only when every unit in that conversion has a published source.

| Kind   | Profile      | What it means                                                      | Still without a source                   |
| ------ | ------------ | ------------------------------------------------------------------ | ---------------------------------------- |
| land   | `standard`   | 1 কাঠা = 720 sq ft, 1 বিঘা = 20 কাঠা (common in Dhaka)             | কাঠা, বিঘা and ছটাক need an official one |
| land   | `decimal33`  | 1 বিঘা = 33 শতক = 20 কাঠা (Rajshahi, Bogura, Gaibandha and others) | ছটাক                                     |
| land   | `chattogram` | 1 কানি = 40 শতক = 20 গণ্ডা. A কানি of 160 শতক is used there too    | কড়া, ক্রান্তি                           |
| gold   | `bajus`      | 1 ভরি = 11.664 g = 16 আনা = 96 রতি                                 | পয়েন্ট                                  |
| gold   | `tola`       | 1 ভরি = 11.6638038 g (180 grains)                                  |                                          |
| weight | `standard`   | 1 সের = 80 তোলা, 1 মণ = 40 সের                                     | পোয়া                                    |
| weight | `market`     | 1 সের = 1 kg, 1 মণ = 40 kg (trade rounding)                        | all                                      |

The sources are in [docs/VERIFY.md](docs/VERIFY.md).

`goldPrice` never ships a price or a VAT rate: you supply both.

### Bangladeshi form fields

```ts
import { parsePhone, formatPhone, parseNid, isValidWalletNumber, findDistrict } from "bangla-kit";

parsePhone("০১৭১২-৩৪৫৬৭৮");
// { national: "01712345678", e164: "+8801712345678", prefix: "017", operator: "Grameenphone" }
formatPhone("8801712345678", { style: "international" }); // "+880 1712-345678"
parseNid("19902691234567890"); // { digits: "...", kind: "old-with-year", birthYear: 1990 }
isValidWalletNumber("01812-345678", "bkash"); // true
findDistrict("Comilla"); // { en: "Cumilla", bn: "কুমিল্লা", division: "Chattogram", ... }
```

With [Zod](https://zod.dev) (v3.25+ or v4, optional peer dependency), validation and clean-up in one step:

```ts
import { z } from "zod";
import { bdPhone, bdNid, bdWallet, bdDistrict, bdPostcode } from "bangla-kit/zod";

const Checkout = z.object({
  phone: bdPhone(), //         "০১৭১২-৩৪৫৬৭৮"  -> "+8801712345678"
  nid: bdNid(), //             "1234 567 890"  -> "1234567890"
  bkash: bdWallet("bkash"), // "+880 1812..."  -> "01812345678"
  district: bdDistrict(), //   "Comilla"       -> "Cumilla"
  postcode: bdPostcode(), //   "১২০৯"          -> "1209"
});
```

## Use it from Claude, Cursor or any MCP client

**Claude Desktop:** download [bangla-kit.mcpb](https://github.com/Imnasir-X/bangla-kit/releases/latest/download/bangla-kit.mcpb), double-click it and press Install. You need nothing else.

Any other MCP client:

```json
{
  "mcpServers": {
    "bangla-kit": { "command": "npx", "args": ["-y", "bangla-kit-mcp"] }
  }
}
```

Then ask: "Write ৳12,50,000.75 on a cheque in Bangla." The assistant calls `to_taka` and gets
`বারো লক্ষ পঞ্চাশ হাজার টাকা পঁচাত্তর পয়সা মাত্র`, exactly.

The server exposes 47 tools. It can mark exam answers against a key, check the figures in a reply against the customer's bill, count what customers complain about, check an SMS list before you pay for it, say whether two records carry the same name, make an SMS cheaper, check a customer's phone number ("is 01612-345678 valid, and which operator?"),
look up a district from an old spelling, count the SMS segments in a Bangla message, convert কাঠা to square feet,
or turn Bijoy text from an old Word file into Unicode. Every tool is local and needs no API key, and a team can share one server over HTTP.
The full list is in [packages/mcp/README.md](packages/mcp/README.md).

It can also go the other way. Ask it to check an invoice line and it calls `verify_amount` with the
figure and the words, then reports `match`, `mismatch` or `unreadable` and the words the figure should
have had. There is a matching [skill](skills/bangla-amount-check/SKILL.md) you can give your assistant.

## API

| Function                                                                                                         | Does                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `toWords(n, opts?)`                                                                                              | Number to Bangla words. Handles 0, negatives, decimals, bigint, Bangla-digit strings. Options: `hundred: "formal" \| "colloquial"`, `lakh: "লক্ষ" \| "লাখ"`, `negativeWord`, `pointWord`, `maxFractionDigits` (10 for numbers) |
| `toTaka(n, opts?)`                                                                                               | Cheque-style taka and poisha with মাত্র. Poisha round half up                                                                                                                                                                  |
| `formatLakh(n, opts?)`                                                                                           | 12,34,56,789 grouping, `digits: "bn"`, `fractionDigits`                                                                                                                                                                        |
| `toBanglaDigits(s)` / `toEnglishDigits(s)` / `convertDigits(s, "bn" \| "en")`                                    | Digit conversion                                                                                                                                                                                                               |
| `cleanText(s, opts?)`                                                                                            | NFC, invisible characters removed (ZWJ and ZWNJ kept), spaces collapsed, dari (।) fixed, Markdown table pipes kept                                                                                                             |
| `toBanglaDate(date?, opts?)`                                                                                     | Bangladesh national calendar (Bangabda, 2019 revision): year, month, day, month name, season, weekday, formatted                                                                                                               |
| `fromBanglaDate(dateOrText)`                                                                                     | Bangla calendar to Gregorian, the exact inverse of `toBanglaDate`. Reads "২২ কার্তিক ১৪৩৩" or `{year, month, day}`                                                                                                             |
| `formatGregorianDate(date?, opts?)`                                                                              | "১৪ ডিসেম্বর ২০২৬", optionally with the weekday                                                                                                                                                                                |
| `formatTime(time?, opts?)` / `timeOfDay(hour)`                                                                   | "বিকাল ৪:৩০" or "বিকাল ৪টা ৩০ মিনিট", with ভোর, সকাল, দুপুর, বিকাল, সন্ধ্যা, রাত                                                                                                                                               |
| `relativeTime(date, base?, opts?)`                                                                               | "এইমাত্র", "৫ মিনিট আগে", "গতকাল", "৩ দিন পরে"                                                                                                                                                                                 |
| `compactNumber(n, opts?)`                                                                                        | "১২.৫ লক্ষ", "১.৩ কোটি", or "1.5 crore"                                                                                                                                                                                        |
| `parseAmount(s)`                                                                                                 | Amounts as people write them: "১২ লাখ ৫০ হাজার", "1.5 crore", "৳ ২.৫ কোটি টাকা", "12,50,000/-", or Bangla words                                                                                                                |
| `checkBangla(s)` / `normalizeBangla(s, opts?)`                                                                   | Find and repair hidden problems: invisible characters, misplaced ZWJ/ZWNJ, vowel signs in PDF order, mixed ড় forms, old khanda-ta, mixed digits. Every issue has its position and a fix when one is safe                      |
| `banglaSearchKey(s, opts?)`                                                                                      | A key so look-alike spellings match. `loose: true` also folds ই/ঈ, ন/ণ, শ/ষ/স and similar                                                                                                                                      |
| `compareBangla(a, b)` / `banglaSortKey(s)`                                                                       | Bangla dictionary order, the same in every browser and Node version (does not depend on ICU)                                                                                                                                   |
| `splitGraphemes(s)` / `graphemeLength(s)` / `truncateText(s, max)`                                               | Count, split and cut text by what people see: conjuncts, vowel signs and emoji stay whole                                                                                                                                      |
| `smsInfo(text, opts?)`                                                                                           | SMS segments (GSM-7 160/153, UCS-2 70/67), characters that force Unicode, remaining space, exact cost for many recipients. Standard 3GPP counting; pass `limits` if your gateway counts differently                            |
| `convertLand` / `convertGold` / `convertWeight` / `parseMeasure` / `formatMeasure` / `goldPrice`                 | Land (কাঠা, বিঘা, শতক, একর...), gold (ভরি, আনা, রতি) and traditional weights (মণ, সের, তোলা). Exact arithmetic, named regional profiles, text like "২ বিঘা ৫ কাঠা", deed-style output, gold pricing with making charge and VAT |
| `fromSpeech(s, opts?)` / `toSpeech(s)` from `bangla-kit/voice`                                                   | Exact values in spoken Bangla, with `sure` and `others`, and figures written as they are said                                                                                                                                  |
| `banglishToBangla(s, opts?)` from `bangla-kit/banglish`                                                          | Bangla typed in English letters into Bangla script, with `sure` and `others` for each word                                                                                                                                     |
| `romanize(s, opts?)` / `slugify(s, opts?)`                                                                       | Bangla in Latin letters (readable `simple` scheme or strict `iso`), and URL slugs with a length limit, `keepBangla` and `-2, -3` collision handling                                                                            |
| `optimizeSms(text, opts?)`                                                                                       | A cheaper text with the same words, every change, and the cost before and after                                                                                                                                                |
| `matchNames(a, b, opts?)`                                                                                        | Compare two names in Bangla or English letters: score, verdict and reasons. For review by a person, see docs/names.md                                                                                                          |
| `findNamePairs(names, other?, opts?)` / `nameKeys(name)` / `explainNameMatch(match)`                             | Same names inside a list or between two lists, keys for your own database, and the reasons in one line                                                                                                                         |
| `checkCampaign(rows, opts)` from `bangla-kit/campaign`                                                           | Cost of an SMS list or log, wrong and repeated numbers, cheaper texts, and the templates that waste the most. It checks how a number is written, not whether it is in use                                                      |
| `readMessages(messages, pack)` from `bangla-kit/messages`                                                        | What a list of customer messages is about, with counts, examples and what was not understood. Also `createMessageReader`, `extendPack`, `soundKey`. **Beta**                                                                   |
| `readOrder(message)` from `bangla-kit/orders`                                                                    | Name, phone, address, area, product and amount in an order message, each with `sure`, `others` and `why`, and what is `missing`                                                                                                |
| `readFactory(heard, { workers, normal? })` from `bangla-kit/factory`                                             | Who, how much and how many in a spoken line from a garment factory, with `questions` to ask in Bangla before you save it                                                                                                       |
| `hideDetails(text, opts?)`, `restoreDetails(text, found)`, `checkAnswer(source, answer)` from `bangla-kit/guard` | Take private details out before an AI sees a text, put them back after, and compare the figures in its answer with the source. **Beta**                                                                                        |
| `checkExamAnswer(key, answer, opts?)`, `checkReaction(text)` from `bangla-kit/exam`                              | Say whether a short answer is right, wrong or for a teacher to judge, and whether a reaction is balanced. See [docs/exam.md](docs/exam.md). **Beta**                                                                           |
| `comparePapers(kind, values)`, `readDate(text)` from `bangla-kit/papers`                                         | Compare one name or birth date across the NID, birth certificate and other papers, and mark the letters that differ. It cannot say which paper is right. **Beta**                                                              |
| `ageOn(birth, on)` from `bangla-kit/papers`                                                                      | Exact age in years, months and days on any date, as job forms ask for it                                                                                                                                                       |
| `UPAZILAS`, `upazilasOf(district)`, `findUpazila(name, district?)` from `bangla-kit/upazilas`                    | Every upazila in both languages, with old names such as ইন্দুরকানী for জিয়ানগর. The list is dated (`UPAZILAS_AS_OF`), includes the eight reported as gazetted in 2026, and has no city thanas                                 |
| `convertOffice(file, opts?)` from `bangla-kit/office`                                                            | Bijoy .docx, .xlsx or .pptx to Unicode, with the words and places to check. **Beta**                                                                                                                                           |
| `bijoyToUnicode` / `unicodeToBijoy` / `detectBanglaEncoding` / `repairBanglaText`                                | Legacy Bijoy (SutonnyMJ) text to Unicode and back, detect the encoding, best-effort repair of pasted PDF text. **Beta**, see docs/bijoy.md                                                                                     |
| `fromWords(s)`                                                                                                   | Bangla number words back to an exact number, and cheque-style taka and poisha: "এক হাজার টাকা পঞ্চাশ পয়সা মাত্র" gives "1000.50"                                                                                              |
| `verifyAmount(figure, words)`                                                                                    | Check a figure against Bangla words, exact to the poisha. Returns `match`, `mismatch` or `unreadable`, both values and the expected words                                                                                      |
| `toOrdinal(n, opts?)`                                                                                            | প্রথম, দ্বিতীয় ... or ১ম, ২য়                                                                                                                                                                                                 |
| `parsePhone(s)` / `isValidPhone(s)` / `normalizePhone(s)` / `formatPhone(s, opts?)`                              | Bangladeshi mobile numbers in any format (+880, 880, 0, Bangla digits, spaces, dashes). Operator by prefix                                                                                                                     |
| `parseNid(s)` / `isValidNid(s)`                                                                                  | NID format: 10-digit smart card, 13-digit, or 17-digit with birth year                                                                                                                                                         |
| `isValidTin(s)` / `isValidBin(s)` / `isValidPostcode(s)`                                                         | 12-digit e-TIN, 9-digit VAT BIN, 4-digit postcode                                                                                                                                                                              |
| `isValidWalletNumber(s, provider)` / `normalizeWalletNumber(s, provider)`                                        | bKash, Nagad, Upay (the mobile number) and Rocket (mobile number plus one digit)                                                                                                                                               |
| `findDistrict(s)` / `findDivision(s)` / `districtsOf(division)`                                                  | All 64 districts and 8 divisions in English and Bangla, with old spellings (Comilla, Bogra, Jessore, Barisal)                                                                                                                  |
| `bangla-kit/zod`: `bdPhone`, `bdNid`, `bdTin`, `bdBin`, `bdPostcode`, `bdWallet`, `bdDistrict`                   | Zod schemas that validate and normalise                                                                                                                                                                                        |

Invalid input throws a `TypeError` or `RangeError`; it never returns a wrong word silently.
The `isValid*` functions return `false` instead of throwing.

Dates and times given as a `Date` or timestamp are read in Bangladesh time (UTC+6) unless you
pass `utcOffsetHours`. The periods of the day are ভোর 4-6, সকাল 6-12, দুপুর 12-15, বিকাল 15-18,
সন্ধ্যা 18-20 and রাত 20-4.

ID checks are **format checks only**. NID, TIN and BIN have no public checksum, so a well-formed
number may still not exist. The operator from `parsePhone` is the one the prefix was issued to;
numbers can be ported to another operator.

## Accuracy

Bangla number words from 0 to 99 are irregular, so each is a hand-written entry. The spelling follows the
Bangla Academy list (for example ২৮ আটাশ, ৫২ বাহান্ন, ৮৮ আটাশি), and every test run compares it with the
[Unicode CLDR list](packages/core/test/fixtures/words-0-99-cldr.json), which was made independently. 87 of the 100
are the same. Seven differ only in ঊন or উন, and six are words with two accepted spellings, such as বিশ and কুড়ি.
`fromWords` reads both. A second native speaker has not signed the list off yet. Found a word you disagree with?
Open an issue with a source.

Every integer from 0 to 20,000, and thousands of random values up to 10^20, are checked by a round trip
`fromWords(toWords(n)) === n`, in both the formal (এক শত, লক্ষ) and colloquial (একশো, লাখ) styles.

The calendar follows the 2019 revision used in Bangladesh: ১ বৈশাখ is 14 April, ২১ ফেব্রুয়ারি is ৮ ফাল্গুন,
১৬ ডিসেম্বর is ১ পৌষ. The West Bengal calendar differs and is planned as an option.

## Tests

```bash
pnpm install
pnpm test
pnpm coverage    # 100% lines
pnpm build
```

## Roadmap

- West Bengal calendar option (needs astronomical month boundaries, planned with verified tables)
- A second native-speaker check of the Bijoy glyph table and the regional land, gold and weight values
- The voice layer and Banglish to Bangla in Python, PHP and Java, then the rest of the library (dates, units and romanisation are only in
  JavaScript today)

## Help check the data

Know Bangla, land measures, gold, or the old Bijoy font? You can check a list in about ten minutes,
with no coding: see [docs/VERIFY.md](docs/VERIFY.md). Reviewers are credited by name.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues get a reply within 24 hours.

## License

MIT, by [Nasir Khan](https://github.com/Imnasir-X).
