# ASL alphabet

`samples.json` holds 2,122 hand positions, each labelled with the letter it makes. They come from the [ASLNow! fingerspelling dataset](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) by way of the npm package [handsign-multilingual](https://www.npmjs.com/package/handsign-multilingual) 0.5.0. Both are free to use with their notices, which the app serves at `/licenses/asl-alphabet.txt`.

```bash
npm run alphabet:train
```

trains the network and writes `src/client/signs/asl-alphabet.json`. It takes under a minute.

```bash
npm run alphabet:evaluate
```

trains five times, each time testing on a fifth of the hands that were kept back. The last result:

| The network is at least | Letters it answers | Right when it answers |
|---|---|---|
| anything | 100% | 92.6% |
| 80% sure | 89% | 96.4% |
| 85% sure (used by the app) | 87% | 96.8% |
| 90% sure | 83% | 97.3% |

**Expect less with a new person.** The samples do not say who made them, so the same person can be in both parts of the test. T, R, S and A are the weakest: closed hands that differ only in where the thumb or a fingertip rests.

J and Z are movements. The samples hold only a still moment of each, so Samjho looks for that moment.

## Adding another alphabet

Add its samples in the same format, train them to a file of their own, and load it in `src/client/signs/alphabet.ts` beside `Alphabet.asl()`. Use only samples whose licence allows a product to be built from them, and have people who sign the language try it before it ships.
