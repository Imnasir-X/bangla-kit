# bangla-kit for PHP

Bangla for real systems: match names across Bangla and English letters, make SMS cheaper, convert
old Bijoy documents to Unicode, and write numbers, taka, phone and NID numbers. It works offline and
gives the same results as the JavaScript, Python and Java versions.

It is not on Packagist yet. Until then, install it from GitHub:

```bash
composer config repositories.bangla-kit vcs https://github.com/Imnasir-X/bangla-kit
composer require bangla-kit/bangla-kit:dev-main
```

PHP 8.1 or newer with `mbstring`. Converting documents also needs the `zip` extension.

## Match names

```php
use BanglaKit\Names;

$m = Names::match('মোঃ রফিকুল ইসলাম', 'Mohammad Rafiqul Islam');
$m['verdict']; // "match"
$m['score'];   // 99

$m = Names::match('নাসির উদ্দিন', 'Nazir Uddin');
$m['verdict']; // "review"
$m['reasons'][0]; // ['code' => 'similar', 'a' => 'নাসির', 'b' => 'nazir', 'score' => 84]

Names::keys('মোঃ রফিকুল ইসলাম') === Names::keys('Md Rafiqul Islam'); // true
```

The score ranks pairs for a person to check. It is not a probability, and two people can share a
name. Do not use it alone to accept or refuse anyone. For a large list, store `Names::keys($name)`
in an indexed table and compare only records that share a key. How it was measured, and where it
fails: [docs/names.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/names.md).

## Make SMS cheaper

```php
use BanglaKit\Sms;

$plan = Sms::optimize('Your bill of ৳1,250 is due on 25 December. Don’t share your PIN – ever.', [
    'costPerSegment' => '0.35',
    'recipients' => 100000,
]);
$plan['text'];           // "Your bill of Tk 1,250 is due on 25 December. Don't share your PIN - ever."
$plan['before']['cost']; // "70000.00"
$plan['after']['cost'];  // "35000.00"

Sms::info(str_repeat('ক', 71))['segments']; // 2
```

Curly quotes, long dashes and ৳ drop the limit of a whole English message from 160 characters to 70.
They are replaced only when that saves money. Words, numbers and Bangla text never change.

## Convert Bijoy documents

```php
use BanglaKit\{Bijoy, Office};

$r = Office::convert(file_get_contents('old.docx')); // .xlsx and .pptx work the same way
file_put_contents('new.docx', $r['file']);
$r['words']; // how many words changed
$r['check']; // words for a person to look at
$r['notes']; // for example ['numbers' => 12]

Bijoy::toUnicode('Avgvi †mvbvi evsjv'); // "আমার সোনার বাংলা"
Bijoy::fromUnicode('আমার সোনার বাংলা'); // "Avgvi †mvbvi evsjv"
```

Only text set in a Bijoy font changes, so English stays English. Layout, tables and formulas stay.
The converter is **beta**: keep the originals and compare. See
[docs/bijoy.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/bijoy.md).

## Numbers, taka, phone and NID

```php
use BanglaKit\{Ids, Numbers};

Numbers::toWords(1250000);   // "বারো লক্ষ পঞ্চাশ হাজার"
Numbers::toTaka('1250.50');  // "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র"
Numbers::formatLakh(1234567, ['digits' => 'bn']); // "১২,৩৪,৫৬৭"
Ids::parsePhone('০১৭১২-৩৪৫৬৭৮')['e164']; // "+8801712345678"
Ids::parseNid('1234567890')['kind']; // "smart"
```

Give money as text or `int`, not `float`. Wrong input throws `InvalidArgumentException`. Phone and
NID checks look at the format only: a well-formed number may not exist.

MIT licence. [All languages, docs and issues](https://github.com/Imnasir-X/bangla-kit).
