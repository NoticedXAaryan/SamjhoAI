import { letterFeatures } from './letter-features';
import { mirrored, poseOf, SHAPE, type Reading } from './hands';

/** What `scripts/train-alphabet.mjs` writes. */
interface ModelFile {
  letters: string;
  layers: { inputs: number; outputs: number; scale: number; weights: string; bias: number[] }[];
  prototypes: { scale: number; perLetter: number; joints: string };
}

export interface Letter {
  letter: string;
  chance: number;
}

/** Below this the network is guessing. `npm run alphabet:evaluate` shows what each choice costs. */
const LEAST_CHANCE = 0.85;
/** Hands further than this from every example of a letter are not making it. 19 of 20 real letters are nearer. */
const FURTHEST = 0.4;

const unpack = (packed: string, scale: number) =>
  Float32Array.from(new Int8Array(Uint8Array.from(atob(packed), (character) => character.charCodeAt(0)).buffer), (value) => value / scale);

/** Reads one-handed fingerspelling, one held letter at a time. */
export class Alphabet {
  private readonly layers;
  private readonly examples;

  constructor(private readonly file: ModelFile) {
    this.layers = file.layers.map((layer) => ({ ...layer, weights: unpack(layer.weights, layer.scale) }));
    this.examples = unpack(file.prototypes.joints, file.prototypes.scale);
  }

  /** American Sign Language. Others can sit beside it. */
  static async asl() {
    return new Alphabet((await import('./asl-alphabet.json')).default);
  }

  read(reading: Reading): Letter | null {
    let best: Letter | null = null;
    for (const hand of reading.hands) {
      const pose = poseOf(hand);
      const letter = this.letterFor((hand.side === 'left' ? mirrored(pose) : pose).shape);
      if (letter && letter.chance > (best?.chance ?? 0)) best = letter;
    }
    return best;
  }

  private letterFor(shape: readonly number[]): Letter | null {
    // `poseOf` halves depth for its own comparisons; the network was trained on all of it.
    const joints = Float32Array.from(shape, (value, index) => (index % 3 === 2 ? value * 2 : value));
    let values: ArrayLike<number> = letterFeatures(joints);
    for (const [index, { inputs, outputs, weights, bias }] of this.layers.entries()) {
      const next = new Float32Array(outputs);
      for (let output = 0; output < outputs; output++) {
        let sum = bias[output];
        for (let at = 0; at < inputs; at++) sum += weights[output * inputs + at] * values[at];
        next[output] = index < this.layers.length - 1 ? Math.max(0, sum) : sum;
      }
      values = next;
    }
    const scores = Array.from(values);
    const top = scores.indexOf(Math.max(...scores));
    const chance = 1 / scores.reduce((sum, score) => sum + Math.exp(score - scores[top]), 0);
    if (chance < LEAST_CHANCE || this.distanceTo(top, joints) > FURTHEST) return null;
    return { letter: this.file.letters[top], chance };
  }

  private distanceTo(letter: number, joints: Float32Array) {
    const { perLetter } = this.file.prototypes;
    let nearest = Infinity;
    for (let example = letter * perLetter; example < (letter + 1) * perLetter; example++) {
      let sum = 0;
      for (let at = 0; at < SHAPE; at++) sum += (joints[at] - this.examples[example * SHAPE + at]) ** 2;
      nearest = Math.min(nearest, Math.sqrt(sum / 21));
    }
    return nearest;
  }
}
