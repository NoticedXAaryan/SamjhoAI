// Trains the small network that reads the ASL alphabet from hand joints.
//
//   node scripts/train-alphabet.mjs            trains on every sample and writes the model
//   node scripts/train-alphabet.mjs evaluate   trains five times, each tested on a fifth it never saw
//
// Plain JavaScript on purpose: it takes about a minute, and there is nothing to install.
import { readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, Worker, workerData, parentPort } from 'node:worker_threads';
import { letterFeatures } from '../src/client/signs/letter-features.ts';

const SOURCE = 'models/asl-alphabet/samples.json';
const MODEL = 'src/client/signs/asl-alphabet.json';
const INPUTS = 63;
const LAYERS = [128, 64];
const EPOCHS = 160;
const BATCH = 32;
const PROTOTYPES = 10;

/** Repeatable random numbers, so that the same data always gives the same model. */
function random(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return { next, spread: (size) => (next() * 2 - 1) * size, normal: () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next()) };
}

function readSamples() {
  const { scale, letters, data } = JSON.parse(readFileSync(SOURCE, 'utf8'));
  const bytes = new Int8Array(Uint8Array.from(Buffer.from(data, 'base64')).buffer);
  const samples = [];
  for (const [label, [, count]] of letters.entries()) {
    for (let index = 0; index < count; index++) {
      const at = samples.length * INPUTS;
      samples.push({ label, joints: Float64Array.from(bytes.subarray(at, at + INPUTS), (value) => value / scale) });
    }
  }
  return { letters: letters.map(([letter]) => letter), samples };
}

const apart = (a, b) => Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0) / 21);

/** Another person making the same letter: turned a little, other proportions, less certain depth. */
function varied(joints, { spread, normal }) {
  const [turn, tilt, lean] = [spread(0.16), spread(0.16), spread(0.16)];
  const depth = 1 + spread(0.2);
  const fingers = Array.from({ length: 5 }, () => 1 + spread(0.07));
  const wide = 1 + spread(0.09);
  const out = new Float64Array(INPUTS);
  for (let joint = 1; joint < 21; joint++) {
    const length = fingers[(joint - 1) >> 2];
    let x = joints[joint * 3] * length * wide;
    let y = joints[joint * 3 + 1] * length;
    let z = joints[joint * 3 + 2] * length * depth;
    [x, y] = [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    [y, z] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
    [x, z] = [x * Math.cos(lean) + z * Math.sin(lean), -x * Math.sin(lean) + z * Math.cos(lean)];
    out.set([x + normal() * 0.02, y + normal() * 0.02, z + normal() * 0.03], joint * 3);
  }
  // The app measures in palms too, so the middle knuckle is always one away.
  const palm = Math.hypot(out[27], out[28], out[29]);
  return out.map((value) => value / palm);
}

function train(samples, classes, seed) {
  const dice = random(seed);
  const sizes = [letterFeatures(samples[0].joints).length, ...LAYERS, classes];
  const layers = sizes.slice(1).map((outputs, index) => {
    const inputs = sizes[index];
    const weights = Float64Array.from({ length: inputs * outputs }, () => dice.normal() * Math.sqrt(2 / inputs));
    const make = (length) => ({ value: new Float64Array(length), slope: new Float64Array(length), mean: new Float64Array(length), power: new Float64Array(length) });
    const layer = { inputs, outputs, weights: make(weights.length), bias: make(outputs) };
    layer.weights.value = weights;
    return layer;
  });
  const order = samples.map((_, index) => index);
  const steps = Math.ceil(samples.length / BATCH) * EPOCHS;
  let step = 0;
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    for (let index = order.length - 1; index > 0; index--) {
      const other = Math.floor(dice.next() * (index + 1));
      [order[index], order[other]] = [order[other], order[index]];
    }
    for (let start = 0; start < order.length; start += BATCH) {
      const batch = order.slice(start, start + BATCH);
      for (const at of batch) learnFrom(layers, letterFeatures(varied(samples[at].joints, dice)), samples[at].label, batch.length, dice);
      step++;
      const rate = 0.002 * (0.02 + 0.98 * 0.5 * (1 + Math.cos((Math.PI * step) / steps)));
      for (const layer of layers) for (const part of [layer.weights, layer.bias]) adjust(part, rate, step, part === layer.weights ? 1e-4 : 0);
    }
  }
  return layers;
}

function forward(layers, input, dice) {
  const activations = [input];
  for (const [index, { inputs, outputs, weights, bias }] of layers.entries()) {
    const from = activations[index];
    const to = new Float64Array(outputs);
    const isLast = index === layers.length - 1;
    for (let output = 0; output < outputs; output++) {
      let sum = bias.value[output];
      for (let at = 0; at < inputs; at++) sum += weights.value[output * inputs + at] * from[at];
      to[output] = isLast ? sum : Math.max(0, sum);
      if (!isLast && dice) to[output] *= dice.next() < 0.15 ? 0 : 1 / 0.85;
    }
    activations.push(to);
  }
  return activations;
}

function softmax(values) {
  const top = Math.max(...values);
  const powers = values.map((value) => Math.exp(value - top));
  const sum = powers.reduce((total, value) => total + value, 0);
  return powers.map((value) => value / sum);
}

function learnFrom(layers, input, label, batch, dice) {
  const activations = forward(layers, input, dice);
  const smooth = 0.02;
  let error = softmax(activations.at(-1)).map((chance, index, { length }) => (chance - (index === label ? 1 - smooth : 0) - smooth / length) / batch);
  for (let index = layers.length - 1; index >= 0; index--) {
    const { inputs, outputs, weights, bias } = layers[index];
    const from = activations[index];
    const back = new Float64Array(inputs);
    for (let output = 0; output < outputs; output++) {
      const slope = error[output];
      if (slope === 0) continue;
      bias.slope[output] += slope;
      for (let at = 0; at < inputs; at++) {
        back[at] += slope * weights.value[output * inputs + at];
        weights.slope[output * inputs + at] += slope * from[at];
      }
    }
    error = index > 0 ? back.map((value, at) => (from[at] > 0 ? value : 0)) : back;
  }
}

/** One step of Adam. */
function adjust({ value, slope, mean, power }, rate, step, decay) {
  for (let index = 0; index < value.length; index++) {
    mean[index] = 0.9 * mean[index] + 0.1 * slope[index];
    power[index] = 0.999 * power[index] + 0.001 * slope[index] ** 2;
    value[index] -= rate * ((mean[index] / (1 - 0.9 ** step)) / (Math.sqrt(power[index] / (1 - 0.999 ** step)) + 1e-8) + decay * value[index]);
    slope[index] = 0;
  }
}

/** Samples spread as far as possible across a letter. A hand far from all of them is not that letter. */
function prototypes(samples, label) {
  const own = samples.filter((sample) => sample.label === label).map(({ joints }) => joints);
  const middle = new Float64Array(INPUTS).map((_, at) => own.reduce((sum, joints) => sum + joints[at], 0) / own.length);
  const chosen = [own.reduce((best, joints) => (apart(joints, middle) < apart(best, middle) ? joints : best))];
  while (chosen.length < PROTOTYPES) {
    const distance = (joints) => Math.min(...chosen.map((other) => apart(joints, other)));
    chosen.push(own.reduce((best, joints) => (distance(joints) > distance(best) ? joints : best)));
  }
  return chosen;
}

/** Near-identical samples are usually the same hand a moment later, so a test must not share them with training. */
function folds(samples) {
  const group = samples.map((_, index) => index);
  const root = (index) => (group[index] === index ? index : (group[index] = root(group[index])));
  for (let a = 0; a < samples.length; a++) {
    for (let b = a + 1; b < samples.length && samples[b].label === samples[a].label; b++) {
      if (apart(samples[a].joints, samples[b].joints) < 0.5 / Math.sqrt(21)) group[root(b)] = root(a);
    }
  }
  const members = Map.groupBy(samples.map((_, index) => index), root);
  const sizes = Array(5).fill(0);
  const fold = new Map();
  for (const [leader, indexes] of [...members].sort((a, b) => b[1].length - a[1].length)) {
    const smallest = sizes.indexOf(Math.min(...sizes));
    fold.set(leader, smallest);
    sizes[smallest] += indexes.length;
  }
  return samples.map((_, index) => fold.get(root(index)));
}

function pack(values, scale) {
  return Buffer.from(Int8Array.from(values, (value) => Math.max(-127, Math.min(127, Math.round(value * scale)))).buffer).toString('base64');
}

function write() {
  const { letters, samples } = readSamples();
  const layers = train(samples, letters.length, 1);
  writeFileSync(MODEL, `${JSON.stringify({
    letters: letters.join(''),
    layers: layers.map(({ inputs, outputs, weights, bias }) => {
      const scale = 127 / weights.value.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      return { inputs, outputs, scale: Number(scale.toPrecision(6)), weights: pack(weights.value, scale), bias: Array.from(bias.value, (value) => Number(value.toFixed(4))) };
    }),
    prototypes: { scale: 40, perLetter: PROTOTYPES, joints: pack(letters.flatMap((_, label) => prototypes(samples, label).flatMap((joints) => [...joints])), 40) },
  })}\n`);
  console.log(`Wrote ${MODEL}`);
}

async function evaluate() {
  const { letters, samples } = readSamples();
  const fold = folds(samples);
  const parts = await Promise.all([0, 1, 2, 3, 4].map((part) => new Promise((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: { part, fold } }).on('message', resolve).on('error', reject);
  })));
  const results = parts.flat();
  const share = (list, test) => ((100 * list.filter(test).length) / list.length).toFixed(1);
  console.log(`Right letter: ${share(results, ({ label, guess }) => label === guess)}% of ${results.length}`);
  for (const least of [0.5, 0.7, 0.8, 0.85, 0.9]) {
    const sure = results.filter(({ chance }) => chance >= least);
    console.log(`  when at least ${least} sure: ${share(sure, ({ label, guess }) => label === guess)}% right, and it answers ${share(results, ({ chance }) => chance >= least)}% of the time`);
  }
  console.log(letters.map((letter, label) => {
    const own = results.filter((result) => result.label === label);
    const wrong = Object.entries(Object.groupBy(own.filter(({ guess }) => guess !== label), ({ guess }) => letters[guess])).sort((a, b) => b[1].length - a[1].length)[0];
    return `  ${letter} ${share(own, ({ guess }) => guess === label)}%${wrong ? `, most often taken for ${wrong[0]}` : ''}`;
  }).join('\n'));
}

if (!isMainThread) {
  const { letters, samples } = readSamples();
  const { part, fold } = workerData;
  const layers = train(samples.filter((_, index) => fold[index] !== part), letters.length, 1);
  parentPort.postMessage(samples.filter((_, index) => fold[index] === part).map(({ label, joints }) => {
    const chances = softmax(forward(layers, letterFeatures(joints)).at(-1));
    const chance = Math.max(...chances);
    return { label, guess: chances.indexOf(chance), chance };
  }));
} else if (process.argv[2] === 'evaluate') {
  await evaluate();
} else {
  write();
}
