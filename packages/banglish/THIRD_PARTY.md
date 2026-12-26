# Where the model comes from

The code of this package is under the MIT license in `LICENSE`. The file `model.bin.gz` is data. It is made by
`scripts/train-spelling.mjs` and `scripts/pack-model.mjs` in the source repository, from these sources.

## Dakshina and Bangla Wikipedia, CC BY-SA 4.0

How people write each Bangla letter in English letters, the words, and which words follow each other come from the
[Dakshina dataset](https://github.com/google-research-datasets/dakshina) by Google LLC: the training part of its Bangla
word lists, and its text from [Bangla Wikipedia](https://bn.wikipedia.org), written by the editors of Wikipedia. Brian
Roark and others describe it in "Processing South Asian Languages Written in the Latin Script: the Dakshina Dataset"
(LREC 2020).

It is used under the [Creative Commons Attribution-ShareAlike 4.0 International
License](https://creativecommons.org/licenses/by-sa/4.0/). It was changed: the text was counted, rare words and
word groups were left out, and the counts were made into small steps. No sentence of it is in the file.

**`model.bin.gz` is under the same license.** You may use it in a product you sell. If you change the file and pass it
on, say where it came from and share it under the same license.

## UNILEX, Unicode License V3

Part of the word list, and how common those words are, come from
[UNILEX](https://github.com/unicode-org/unilex) by way of the `bangla-kit` package.

```text
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 2017-2024 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.

SPDX-License-Identifier: Unicode-3.0
```
