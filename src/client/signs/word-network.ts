import type { Reading } from './hands';
import { wordFeatures } from './word-features';

interface Packed {
  weights: { scale: number; values: string };
  bias: number[];
}

/** What `models/asl-words/train.py` writes. */
interface ModelFile {
  words: string[];
  steps: number;
  width: number;
  channels: number;
  kernel: number;
  enter: Packed;
  blocks: { overTime: Packed; grow: Packed; scale: number[] }[];
  leave: Packed;
}

interface Layer {
  weights: Float32Array;
  bias: Float32Array;
}

export interface Guess {
  word: string;
  chance: number;
}

/** The recordings are labelled with one token per sign. This is how they read. */
const WRITTEN: Record<string, string> = {
  callonphone: 'call', frenchfries: 'french fries', glasswindow: 'window', haveto: 'have to', hesheit: 'he / she / it',
  icecream: 'ice cream', minemy: 'my', thankyou: 'thank you', tv: 'TV', weus: 'we',
};

const unpack = ({ weights, bias }: Packed): Layer => ({
  weights: Float32Array.from(
    new Int8Array(Uint8Array.from(atob(weights.values), (character) => character.charCodeAt(0)).buffer),
    (value) => value / weights.scale,
  ),
  bias: Float32Array.from(bias),
});

/** `to` += `from` times the weights, plus the bias. */
function apply({ weights, bias }: Layer, from: Float32Array, to: Float32Array) {
  to.set(bias);
  for (let input = 0; input < from.length; input++) {
    const value = from[input];
    if (value === 0) continue;
    for (let output = 0, at = input * to.length; output < to.length; output++, at++) to[output] += value * weights[at];
  }
}

/** Names the sign that a few seconds of hands made, as a whole. */
export class WordNetwork {
  readonly words: string[];
  private readonly enter;
  private readonly blocks;
  private readonly leave;

  constructor(private readonly file: ModelFile) {
    this.words = file.words.map((word) => WRITTEN[word] ?? word);
    this.enter = unpack(file.enter);
    this.blocks = file.blocks.map(({ overTime, grow, scale }) => ({ overTime: unpack(overTime), grow: unpack(grow), scale }));
    this.leave = unpack(file.leave);
  }

  /** 250 everyday signs of American Sign Language. Others can sit beside it. */
  static async asl() {
    return new WordNetwork((await import('./asl-words.json')).default);
  }

  /** The likeliest words, best first. Empty when the hands were hardly seen. */
  read(readings: readonly Reading[], most = 3): Guess[] {
    const features = wordFeatures(readings.map(({ time, hands, face }) => ({ time, hands, face: face ?? null })));
    if (!features) return [];
    const scores = this.run(features);
    const top = scores.reduce((best, score) => Math.max(best, score));
    const powers = scores.map((score) => Math.exp(score - top));
    const sum = powers.reduce((total, power) => total + power);
    return Array.from(powers, (power, index) => ({ word: this.words[index], chance: power / sum }))
      .sort((a, b) => b.chance - a.chance)
      .slice(0, most);
  }

  private run(features: Float32Array) {
    const { steps, width, channels, kernel } = this.file;
    let moments = Array.from({ length: steps }, (_, step) => {
      const moment = new Float32Array(channels);
      apply(this.enter, features.subarray(step * width, (step + 1) * width).map((value) => Math.tanh(value / 2) * 2), moment);
      return moment.map((value) => Math.max(0, value));
    });
    for (const [index, { overTime, grow, scale }] of this.blocks.entries()) {
      moments = moments.map((moment, step) => {
        const mixed = Float32Array.from(overTime.bias);
        for (let k = 0; k < kernel; k++) {
          const other = moments[step + (k - (kernel >> 1)) * 2 ** index];
          if (other) for (let channel = 0; channel < channels; channel++) mixed[channel] += other[channel] * overTime.weights[k * channels + channel];
        }
        const grown = new Float32Array(channels);
        apply(grow, mixed, grown);
        return moment.map((value, channel) => value + scale[channel] * Math.max(0, grown[channel]));
      });
    }
    const pooled = new Float32Array(channels * 2);
    for (let channel = 0; channel < channels; channel++) {
      const values = moments.map((moment) => moment[channel]);
      pooled[channel] = values.reduce((sum, value) => sum + value, 0) / steps;
      pooled[channels + channel] = Math.max(...values);
    }
    const scores = new Float32Array(this.words.length);
    apply(this.leave, pooled, scores);
    return scores;
  }
}
