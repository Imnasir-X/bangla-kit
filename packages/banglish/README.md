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
- 4.5 MB, and about 40 ms for a sentence.
- The same text always gives the same answer.
- Every word says whether it is `sure`, and what else it could be.

In a browser, put `model.bin.gz` from this package on your site: `await loadBanglish("/model.bin.gz")`.

## How good is it?

| Right words                                               | Without this package | With it |
| --------------------------------------------------------- | -------------------: | ------: |
| Wikipedia sentences that people wrote in Banglish (6,767) |                79.8% |   87.5% |
| Chat messages that an AI model wrote (1,993)              |                90.7% |   96.3% |

It has not been measured on real people's chat yet, and that will be harder. A large AI model still does better.
[How it was measured, and where it fails](https://github.com/Imnasir-X/bangla-kit/blob/main/docs/banglish.md).

## License

The code is MIT. The model file is made from Bangla Wikipedia, the Dakshina dataset, wordfreq and other open data, and is under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See `THIRD_PARTY.md`.
