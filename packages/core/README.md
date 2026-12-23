# bangla-kit

Zero-dependency, fully typed Bangla utilities: number to words, cheque-style taka text, lakh and crore
formatting, digit conversion, text cleanup, name matching across Bangla and English letters, SMS
segment counts and cheaper texts, a beta Bijoy converter for text and whole Office files, the
Bangladesh national calendar, land, gold and weight units, romanisation, URL slugs, and Bangladeshi
form fields: mobile numbers, NID, TIN, BIN, postcodes, mobile wallet accounts and all 64 districts.
Optional Zod schemas at `bangla-kit/zod`. ESM and CJS.

```bash
npm install bangla-kit
```

```ts
import { toWords, toTaka, formatLakh, toBanglaDate, verifyAmount } from "bangla-kit";

toWords(1250000); // "বারো লক্ষ পঞ্চাশ হাজার"
toTaka(1250.5); // "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র"
formatLakh(1234567, { digits: "bn" }); // "১২,৩৪,৫৬৭"
toBanglaDate("2026-11-07").formatted; // "২২ কার্তিক ১৪৩৩"
verifyAmount("৳1,250.50", "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র").status; // "match"

parsePhone("০১৭১২-৩৪৫৬৭৮").e164; // "+8801712345678"
findDistrict("Comilla")?.bn; // "কুমিল্লা"
```

```ts
import { bdPhone, bdNid } from "bangla-kit/zod";
bdPhone().parse("01712-345678"); // "+8801712345678"
```

```ts
import { smsInfo, romanize, slugify, bijoyToUnicode, convertLand } from "bangla-kit";

smsInfo("ক".repeat(71)).segments; // 2
romanize("কুমিল্লা"); // "Cumilla"
slugify("আমার সোনার বাংলা"); // "amar-sonar-bangla"
bijoyToUnicode("Avgvi †mvbvi evsjv"); // "আমার সোনার বাংলা" (beta)
convertLand(5, "কাঠা", "বর্গফুট").text; // "৩,৬০০ বর্গফুট"
```

```ts
import { matchNames, optimizeSms } from "bangla-kit";

matchNames("মোঃ রফিকুল ইসলাম", "Mohammad Rafiqul Islam").verdict; // "match"
optimizeSms("Your bill is ৳1,250").text; // "Your bill is Tk 1,250"
```

On the command line, with nothing uploaded:

```bash
npx bangla-kit convert "old Bijoy files"
```

```bash
npx bangla-kit names customers.csv --same dob --out pairs.csv
```

Name matching ranks pairs for a person to check. Two people can share a name, so do not use it alone
to accept or refuse anyone.

Playground: https://imnasir-x.github.io/bangla-kit/

Full docs: https://github.com/Imnasir-X/bangla-kit#readme
