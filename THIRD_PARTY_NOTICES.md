# Third-party notices

## Bijoy glyph list

`packages/core/src/bijoy-data.ts` contains a glyph-to-Unicode list derived from
`@abdalgolabs/ansi-unicode-converter` and cross-read against `bijoy-unicode-converter`. The first is
used under the MIT licence:

```
MIT License

Copyright (c) 2026 abdnahid

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute,
sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Wikidata

The accuracy of name matching was measured with labels from [Wikidata](https://www.wikidata.org),
released under CC0. That data is not included in this repository or in any package.

## Vashantor and ANCHOLIK-NER

`packages/core/data/dialect-words.tsv` has single words from
[Vashantor](https://doi.org/10.17632/bj5jgk878b) and
[ANCHOLIK-NER](https://zenodo.org/records/17806539), both under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They were picked, given a meaning and merged
with our own list. The `source` column says which. No sentence was copied.

## Dakshina, Bangla Wikipedia, wordfreq and others

`packages/banglish/model.bin.gz` is made from the
[Dakshina dataset](https://github.com/google-research-datasets/dakshina) by Google LLC, and from Bangla Wikipedia, wordfreq, Common Voice, MASSIVE and the CMU Pronouncing Dictionary. It is under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The details are in
`packages/banglish/THIRD_PARTY.md`.
