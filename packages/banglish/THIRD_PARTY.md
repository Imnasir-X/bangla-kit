# Where the model comes from

The code of this package is under the MIT license in `LICENSE`. The file `model.bin.gz` is data. It is made by
the scripts in `scripts/` in the source repository, from these sources. No sentence of them is in the file, only counts.

## Dakshina and Bangla Wikipedia, CC BY-SA 4.0

How people write each Bangla letter in English letters comes from the training part of the Bangla word lists in the
[Dakshina dataset](https://github.com/google-research-datasets/dakshina) by Google LLC. Words, and which words follow
each other, come from [Bangla Wikipedia](https://bn.wikipedia.org), written by the editors of Wikipedia, as prepared by
[TensorFlow Datasets](https://www.tensorflow.org/datasets/catalog/wikipedia) (2023). Brian Roark and others describe it in "Processing South Asian Languages Written in the Latin Script: the Dakshina Dataset"
(LREC 2020).

They are used under the [Creative Commons Attribution-ShareAlike 4.0 International
License](https://creativecommons.org/licenses/by-sa/4.0/). They were changed: the text was counted, rare words and
word groups were left out, and the counts were made into small steps.

**`model.bin.gz` is under the same license.** You may use it in a product you sell. If you change the file and pass it
on, say where it came from and share it under the same license.

## wordfreq, CC BY-SA 4.0

How common Bangla and English words are comes in part from [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1 by Robyn
Speer. Its data is under CC BY-SA 4.0 and was changed in the same way. wordfreq is made from these sources, which it asks
to name:

- [Google Books Ngram Viewer](http://books.google.com/ngrams) and Google Books Syntactic Ngrams
- [OpenSubtitles](http://www.opensubtitles.org/), by way of [OPUS OpenSubtitles 2018](http://opus.nlpl.eu/OpenSubtitles.php)
- SUBTLEX-US, SUBTLEX-UK, SUBTLEX-CH, SUBTLEX-DE and SUBTLEX-NL by Marc Brysbaert and others, which are freely available
  at <http://crr.ugent.be/programs-data/subtitle-frequencies>
- The [Leeds Internet Corpus](http://corpus.leeds.ac.uk/list.html) of the University of Leeds Centre for Translation
  Studies, [Wikipedia](http://www.wikipedia.org), [ParaCrawl](https://paracrawl.eu), and counts of words on Twitter

## Common Voice, CC0

Everyday sentences come from the Bangla part of [Mozilla Common Voice](https://github.com/common-voice/common-voice),
which people gave to the public domain.

## MASSIVE and SLURP, CC BY 4.0

Spoken requests come from the Bangla part of [MASSIVE](https://github.com/alexa/massive) 1.1 by Amazon.com, Inc., which
is a translation of [SLURP](https://github.com/pswietojanski/slurp) by Emanuele Bastianelli and others. Both are under the
[Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/). Only counts were
taken from them.

## CMU Pronouncing Dictionary

How English words sound comes from the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict).

```text
Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
   The contents of this file are deemed to be source code.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in
   the documentation and/or other materials provided with the
   distribution.

This work was supported in part by funding from the Defense Advanced
Research Projects Agency, the Office of Naval Research and the National
Science Foundation of the United States of America, and by member
companies of the Carnegie Mellon Sphinx Speech Consortium. We acknowledge
the contributions of many volunteers to the expansion and improvement of
this dictionary.

THIS SOFTWARE IS PROVIDED BY CARNEGIE MELLON UNIVERSITY ``AS IS'' AND
ANY EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL CARNEGIE MELLON UNIVERSITY
NOR ITS EMPLOYEES BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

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
