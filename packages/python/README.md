# bangla-kit for Python

Bangla for real systems: match names across Bangla and English letters, make SMS cheaper, convert
old Bijoy documents to Unicode, and write numbers, taka, phone and NID numbers. It works offline, has
no dependencies, and gives the same results as the JavaScript, PHP and Java versions.

It is not on PyPI yet. Until then, install it from GitHub:

```bash
pip install "git+https://github.com/Imnasir-X/bangla-kit#subdirectory=packages/python"
```

Python 3.9 or newer.

## Match names

```pycon
>>> from bangla_kit import match_names, name_keys
>>> m = match_names("মোঃ রফিকুল ইসলাম", "Mohammad Rafiqul Islam")
>>> m.verdict, m.score
('match', 99)
>>> m = match_names("নাসির উদ্দিন", "Nazir Uddin")
>>> m.verdict, m.score
('review', 90)
>>> m.reasons[0]
NameReason(code='similar', a='নাসির', b='nazir', score=84)
>>> name_keys("মোঃ রফিকুল ইসলাম") == name_keys("Md Rafiqul Islam")
True

```

The score ranks pairs for a person to check. It is not a probability, and two people can share a
name. Do not use it alone to accept or refuse anyone. For a large list, group the records by
`name_keys` first and compare only records that share a key. How it was measured, and where it fails:
[docs/names.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/names.md).

## Make SMS cheaper

```pycon
>>> from bangla_kit import optimize_sms, sms_info
>>> plan = optimize_sms(
...     "Your bill of ৳1,250 is due on 25 December. Don’t share your PIN – ever.",
...     cost_per_segment="0.35",
...     recipients=100000,
... )
>>> plan.text
"Your bill of Tk 1,250 is due on 25 December. Don't share your PIN - ever."
>>> plan.before.cost, plan.after.cost
('70000.00', '35000.00')
>>> sms_info("ক" * 71).segments
2

```

Curly quotes, long dashes and ৳ drop the limit of a whole English message from 160 characters to 70.
They are replaced only when that saves money. Words, numbers and Bangla text never change.

## Convert Bijoy documents

```python
from pathlib import Path
from bangla_kit import convert_office

for path in Path("old").glob("*.docx"):  # .xlsx and .pptx work the same way
    result = convert_office(path.read_bytes())
    Path("new", path.name).write_bytes(result.file)
    print(path.name, result.words, "words changed, please check:", result.check, result.notes)
```

```pycon
>>> from bangla_kit import bijoy_to_unicode, unicode_to_bijoy
>>> bijoy_to_unicode("Avgvi †mvbvi evsjv")
'আমার সোনার বাংলা'
>>> unicode_to_bijoy("আমার সোনার বাংলা")
'Avgvi †mvbvi evsjv'

```

Only text set in a Bijoy font changes, so English stays English. Layout, tables and formulas stay.
The converter is **beta**: keep the originals and compare. See
[docs/bijoy.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/bijoy.md).

## Numbers, taka, phone and NID

```pycon
>>> from bangla_kit import to_words, to_taka, format_lakh, parse_phone, parse_nid
>>> to_words(1250000)
'বারো লক্ষ পঞ্চাশ হাজার'
>>> to_taka("1250.50")
'এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র'
>>> format_lakh(1234567, digits="bn")
'১২,৩৪,৫৬৭'
>>> parse_phone("০১৭১২-৩৪৫৬৭৮").e164
'+8801712345678'
>>> parse_nid("1234567890").kind
'smart'

```

Give money as text, `int` or `Decimal`. Wrong input raises `ValueError`. Phone and NID checks look at
the format only: a well-formed number may not exist.

MIT licence. [All languages, docs and issues](https://github.com/Imnasir-X/bangla-kit).
