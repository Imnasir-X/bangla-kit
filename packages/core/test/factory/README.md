# Factory lines for measuring

Lines that the owner of a small garment factory might say, each with the right entries.

| File                                | Lines | What it is                                                            |
| ----------------------------------- | ----: | --------------------------------------------------------------------- |
| `tuning-1` to `tuning-4`            |   660 | The rules were written against these                                  |
| `held-out-1` to `held-out-4`        |   600 | Kept apart until the first version was finished. 4 is strong dialect  |
| `held-out-5` and `held-out-6`       |   400 | Written after those mistakes were fixed. 6 is strong dialect          |
| `held-out-7`                        |   250 | Written after that                                                    |
| `held-out-8` and `held-out-9`       |   400 | Written before the second round of fixes, and opened after it         |
| `held-out-10`                       |   200 | Written after the mistakes in 8 and 9 were fixed. The last fair test  |
| `spoken/*.voice-1`, `voice-2`       |       | The same lines, spoken by a computer voice and heard by a small model |
| `spoken/*.voice-1-noise`            |       | The same, with the noise of a sewing floor added                      |
| `spoken/*.voice-1-slow` and `-fast` |       | The same recordings, played slower and faster to the same model       |

A held-out set is fair only once, on its first run. Those scores are in [docs/factory.md](../../../../docs/factory.md).
All of them have been used now, so write new lines before you measure a change. `score.ts` judges them.

An AI model wrote the lines, and the same model wrote the rules. No real person said any of them, and no speaker of the
dialects has checked them. The workers in `workers.json` are common names put together at random.

| Key       | Meaning                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `workers` | Which list in `workers.json` the factory has                                 |
| `say`     | What the owner said                                                          |
| `heard`   | What the recogniser wrote                                                    |
| `entries` | The right answer. `worker` is left out when it is unclear or not on the list |
| `ask`     | Why a careful person would ask here                                          |
