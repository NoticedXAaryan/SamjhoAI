// Turns joints into what the network is given, several times over with small changes.
//
//   node models/asl-words/features.mjs <folder with *.jsonl from extract.mjs> <folder to write to> [changes per clip]
import { createReadStream, createWriteStream, readdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { STEPS, WIDTH, wordFeatures } from '../../src/client/signs/word-features.ts';

const [from, to, changes = '8'] = process.argv.slice(2);
const FPS = 12;

let state = 7;
const next = () => {
  state = (state + 0x6d2b79f5) | 0;
  let value = Math.imul(state ^ (state >>> 15), 1 | state);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
};
const spread = (size) => (next() * 2 - 1) * size;
const normal = () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next());

function framesOf(clip) {
  return clip.frames.map(({ f, h }, index) => ({
    time: (index * 1_000) / FPS,
    face: f && { x: f[0], y: f[1], width: f[2] },
    hands: h.map(([side, , joints]) => ({
      side: side === 0 ? 'left' : 'right',
      points: Array.from({ length: 21 }, (_, joint) => ({ x: joints[joint * 3], y: joints[joint * 3 + 1], z: joints[joint * 3 + 2] })),
    })),
  }));
}

/** Another person, camera and computer: other proportions, a tilted picture, a sign cut short, missed pictures. */
function varied(frames) {
  const seen = frames.filter(({ hands }) => hands.length > 0);
  if (seen.length < 4) return frames;
  const [start, end] = [seen[0].time, seen.at(-1).time];
  const [cutStart, cutEnd] = [next() * 0.12 * (end - start), next() * 0.12 * (end - start)];
  const [turn, wide, tall, deep] = [spread(0.15), 1 + spread(0.1), 1 + spread(0.1), 1 + spread(0.25)];
  const fingers = Array.from({ length: 5 }, () => 1 + spread(0.08));
  const pace = Math.exp(spread(0.3));
  const missed = next() < 0.5 ? next() * 0.4 : 0;
  const noFace = next() < 0.1;
  const [faceX, faceY, faceWidth] = [normal() * 0.06, normal() * 0.06, Math.exp(normal() * 0.07)];
  const shake = 0.0015 + next() * 0.003;
  const place = ({ x, y, z }) => {
    const [a, b] = [(x - 0.4) * wide, (y - 0.5) * tall];
    return { x: a * Math.cos(turn) - b * Math.sin(turn), y: a * Math.sin(turn) + b * Math.cos(turn), z: z * deep };
  };
  return frames.filter(({ time }) => time >= start + cutStart && time <= end - cutEnd).map(({ time, face, hands }) => ({
    time: time * pace + spread(12),
    face: face && !noFace ? { ...place({ ...face, x: face.x + faceX * face.width, y: face.y + faceY * face.width, z: 0 }), width: face.width * faceWidth } : null,
    hands: next() < missed ? [] : hands.map(({ side, points }) => ({
      side,
      points: points.map((point, joint) => {
        const base = joint === 0 ? point : points[joint < 5 ? 0 : Math.floor((joint - 1) / 4) * 4 + 1];
        const longer = joint === 0 ? 1 : fingers[(joint - 1) >> 2];
        const stretched = { x: base.x + (point.x - base.x) * longer, y: base.y + (point.y - base.y) * longer, z: base.z + (point.z - base.z) * longer };
        const placed = place(stretched);
        return { x: placed.x + normal() * shake, y: placed.y + normal() * shake, z: placed.z + normal() * shake * 1.5 };
      }),
    })),
  }));
}

const out = Object.fromEntries(['train', 'val', 'test'].map((split) => [split, { file: createWriteStream(`${to}/${split}.f32`), clips: [] }]));
let skipped = 0;
for (const name of readdirSync(from).filter((file) => file.endsWith('.jsonl'))) {
  for await (const line of createInterface({ input: createReadStream(`${from}/${name}`) })) {
    let clip;
    try {
      clip = JSON.parse(line);
    } catch {
      continue; // The last line of a file that is still being written.
    }
    const frames = framesOf(clip);
    const plain = wordFeatures(frames);
    if (!plain) {
      skipped++;
      continue;
    }
    const { file, clips } = out[clip.split];
    const versions = clip.split === 'train' ? [plain, ...Array.from({ length: changes - 1 }, () => wordFeatures(varied(frames)) ?? plain)] : [plain];
    for (const version of versions) if (!file.write(Buffer.from(version.buffer))) await new Promise((resolve) => file.once('drain', resolve));
    clips.push([clip.sign, clip.who]);
  }
}
writeFileSync(`${to}/clips.json`, JSON.stringify({ steps: STEPS, width: WIDTH, changes: Number(changes), ...Object.fromEntries(Object.entries(out).map(([split, { clips }]) => [split, clips])) }));
await Promise.all(Object.values(out).map(({ file }) => new Promise((resolve) => file.end(resolve))));
console.log(Object.entries(out).map(([split, { clips }]) => `${split} ${clips.length}`).join(', '), `skipped ${skipped}`);
