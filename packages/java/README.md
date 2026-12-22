# bangla-kit for Java

Bangla for real systems: match names across Bangla and English letters, make SMS cheaper, convert
old Bijoy documents to Unicode, and write numbers, taka, phone and NID numbers. It works offline, has
no dependencies, runs on Java 8 and newer, and gives the same results as the JavaScript, Python and
PHP versions. Every class is safe to use from many threads.

Download `bangla-kit-0.3.0.jar` from the
[releases page](https://github.com/Imnasir-X/bangla-kit/releases) and add it to your project, or put
it in your company's Maven repository:

```bash
mvn install:install-file -Dfile=bangla-kit-0.3.0.jar
```

```xml
<dependency>
  <groupId>io.github.imnasir-x</groupId>
  <artifactId>bangla-kit</artifactId>
  <version>0.3.0</version>
</dependency>
```

## Match names

```java
import io.github.imnasirx.banglakit.Names;

Names.Match m = Names.match("মোঃ রফিকুল ইসলাম", "Mohammad Rafiqul Islam");
m.verdict; // "match"
m.score;   // 99

m = Names.match("নাসির উদ্দিন", "Nazir Uddin");
m.verdict; // "review"
m.reasons.get(0).code; // "similar"

Names.keys("মোঃ রফিকুল ইসলাম").equals(Names.keys("Md Rafiqul Islam")); // true
```

The score ranks pairs for a person to check. It is not a probability, and two people can share a
name. Do not use it alone to accept or refuse anyone. For a large list, index the records by
`Names.keys(name)` and compare only records that share a key. How it was measured, and where it
fails: [docs/names.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/names.md).

## Make SMS cheaper

```java
import io.github.imnasirx.banglakit.Sms;

Sms.Plan plan = Sms.optimize(
    "Your bill of ৳1,250 is due on 25 December. Don’t share your PIN – ever.",
    new Sms.Options().costPerSegment("0.35").recipients(100000));
plan.text;        // "Your bill of Tk 1,250 is due on 25 December. Don't share your PIN - ever."
plan.before.cost; // "70000.00"
plan.after.cost;  // "35000.00"
```

Curly quotes, long dashes and ৳ drop the limit of a whole English message from 160 characters to 70.
They are replaced only when that saves money. Words, numbers and Bangla text never change.

## Convert Bijoy documents

```java
import io.github.imnasirx.banglakit.Bijoy;
import io.github.imnasirx.banglakit.Office;

Office.Result r = Office.convert(Files.readAllBytes(Paths.get("old.docx"))); // or .xlsx, .pptx
Files.write(Paths.get("new.docx"), r.file);
r.words; // how many words changed
r.check; // words for a person to look at
r.notes; // for example {numbers=12}

Bijoy.toUnicode("Avgvi †mvbvi evsjv"); // "আমার সোনার বাংলা"
Bijoy.fromUnicode("আমার সোনার বাংলা"); // "Avgvi †mvbvi evsjv"
```

Only text set in a Bijoy font changes, so English stays English. Layout, tables and formulas stay.
Documents are converted in memory and never written to a temporary folder. The converter is
**beta**: keep the originals and compare. See
[docs/bijoy.md](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/bijoy.md).

## Numbers, taka, phone and NID

```java
import io.github.imnasirx.banglakit.Ids;
import io.github.imnasirx.banglakit.Numbers;

Numbers.toWords("1250000");  // "বারো লক্ষ পঞ্চাশ হাজার"
Numbers.toTaka("1250.50");   // "এক হাজার দুই শত পঞ্চাশ টাকা পঞ্চাশ পয়সা মাত্র"
Numbers.formatLakh("1234567"); // "12,34,567"
Ids.parsePhone("০১৭১২-৩৪৫৬৭৮").e164; // "+8801712345678"
Ids.parseNid("1234567890").kind; // "smart"
```

Numbers are given as text so that money stays exact. Wrong input throws `IllegalArgumentException`.
Phone and NID checks look at the format only: a well-formed number may not exist.

MIT licence. [All languages, docs and issues](https://github.com/Imnasir-X/bangla-kit).
