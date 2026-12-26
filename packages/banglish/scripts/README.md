# Making model.bin.gz

It takes about two minutes and 7 GB of memory. The same files give the same model, byte for byte. Get these first:

- [Dakshina](https://github.com/google-research-datasets/dakshina) 1.0
- Bangla Wikipedia from TensorFlow Datasets: the eight files
  `https://storage.googleapis.com/tfds-data/datasets/wikipedia/20230601.bn/1.0.0/wikipedia-train.tfrecord-0000N-of-00008`
- `server/data/bn/*.txt` of [Common Voice](https://github.com/common-voice/common-voice)
- `bn-BD.jsonl` of [MASSIVE](https://github.com/alexa/massive) 1.1
- `cmudict.dict` of the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict)
- `large_bn.msgpack.gz` and `large_en.msgpack.gz` of [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1

Then, from the top folder of this repository:

```bash
pnpm --filter bangla-kit build
cd packages/banglish/scripts
node read-text.mjs dakshina_dataset_v1.0/bn work/text wikipedia-train.tfrecord-* *.txt bn-BD.jsonl
node train-spelling.mjs dakshina_dataset_v1.0/bn work
node english-words.mjs cmudict.dict large_en.msgpack.gz large_bn.msgpack.gz work
node --max-old-space-size=7000 pack-model.mjs work large_bn.msgpack.gz ../model.bin.gz
```

`read-text.mjs` leaves out every Wikipedia article and sentence that shares a run of words with the practice and test
sentences of Dakshina, so that the scores in `docs/banglish.md` mean something.
