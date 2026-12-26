# bangla-kit-banglish

Banglish has one spelling for many words. **pore** can be পরে (after) or পড়ে (reading, falling). This package reads the
whole sentence and picks the right one.

```bash
npm install bangla-kit bangla-kit-banglish
```

```ts
import { banglishToBangla } from "bangla-kit/banglish";
import { loadBanglish } from "bangla-kit-banglish";

const model = await loadBanglish(); // once: it takes about a third of a second
banglishToBangla("ami boi pore ghumabo", { model }).text; // "আমি বই পড়ে ঘুমাবো"
banglishToBangla("kajer pore bari jabo", { model }).text; // "কাজের পরে বাড়ি যাবো"
```

- Runs on your own computer or in the browser. No internet, no key, no cost, and the text goes nowhere.
- 3.2 MB, and about 30 ms for a sentence.
- The same text always gives the same answer.
- Every word says whether it is `sure`, and what else it could be.

In a browser, put `model.bin.gz` from this package on your site: `await loadBanglish("/model.bin.gz")`.

## How good is it?

On 6,767 words from sentences that other people wrote in Banglish, 85.9% were exactly the expected word, against 79.6%
without this package. When it was sure, 94.2% were right. A large AI model still does better. It learned from Wikipedia,
so it is stronger on written Bangla than on chat. [How it was measured, and where it
fails](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/banglish.md).

## License

The code is MIT. The model file is made from Bangla Wikipedia and the Dakshina dataset and is under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See `THIRD_PARTY.md`.
