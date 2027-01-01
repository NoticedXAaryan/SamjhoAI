# ASL words

Samjho reads 250 everyday signs of American Sign Language. They are learned from [PopSign ASL v1.0](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/), phone recordings of Deaf signers by Georgia Tech and the Deaf Professional Arts Network, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app serves the notice at `/licenses/asl-words.txt`.

## How well it does

Measured on 1,395 recordings of 8 people who were not in the training, with the model the app uses:

| The network is at least | Signs it answers | Right when it answers |
|---|---|---|
| anything | 100% | 75.1% |
| 30% sure | 81% | 84.6% |
| 40% sure | 70% | 88.8% |
| 50% sure (used by the app) | 61% | 92.8% |
| 60% sure | 50% | 96.3% |
| 70% sure | 41% | 97.9% |

The right sign is among its first three guesses 91.1% of the time. It learned from about 45 recordings of each sign, by 31 people.

Chance would be right 0.4% of the time. From 50% sure, the app writes the word down. Below that it shows up to three words to choose from.

**Expect less in a meeting.** The recordings are single signs, made facing a phone at arm's length. Nobody has yet measured signs made in conversation, at a desk or in poor light.

Weakest in the test: beside, mouth, there, chin, fish, mom, ride and tooth, each right at most once in six tries. Some of these look the same to a model that sees hands and the place of the face, but not lips, eyes or expression.

This reads one word at a time. It does not understand ASL grammar, and a list of words is not a translation.

## Training it again

Needs Python, ffmpeg and about an hour for every dozen recordings of each sign.

```bash
pip install mediapipe jax optax numpy
```

```bash
python models/asl-words/extract.py joints 4
```

downloads recordings, runs the app's own hand and face models over them, and keeps only where the joints were. It goes on where it stopped.

```bash
node models/asl-words/features.mjs joints features 6
```

turns joints into what the network is given, using the same code as the app, with small changes of speed, place, size and angle.

```bash
python models/asl-words/train.py features 60
```

trains, tests on the people kept back, and writes `src/client/signs/asl-words.json`. Update the table above with what it prints. Then choose `SURE` in `word-writer.ts` from the validation figures, not from the test.

## Adding another language

Record or find single signs whose licence allows a product to be built from them, with at least ten signers, and keep some of those people out of the training. Point `extract.py` at the recordings, write the model to a file of its own, and load it in `src/client/signs/word-network.ts` beside `WordNetwork.asl()`. Have people who sign the language try it before it ships.
