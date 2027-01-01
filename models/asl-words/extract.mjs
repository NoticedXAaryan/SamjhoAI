// Downloads recordings of signs, runs the app's own hand model over them, and keeps only where the joints were.
//
//   node models/asl-words/extract.mjs <folder> [passes] [worker] [workers]
//
// Every pass takes about 16 more recordings of each of the 250 signs, a gigabyte a minute, so start several workers.
// Stopping is safe: it goes on where it was. Needs ffmpeg and Playwright's Chromium.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, extname } from 'node:path';
import { chromium } from '@playwright/test';

const SOURCE = 'https://signdata.cc.gatech.edu';
const DATASET = 'popsign_v1_0/game';
const CLIP_BYTES = 6_500_000;
const PER_PASS = { train: 10, test: 4, val: 2 };
const FPS = 12;
const HEIGHT = 480;
const LONGEST_FRAMES = 60;

const [folder, passes = '2', worker = '0', workers = '1'] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const stateFile = `${folder}/state-${worker}.json`;
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};

const files = {
  '/': ['<body>', 'text/html'],
  '/vision.mjs': ['node_modules/@mediapipe/tasks-vision/vision_bundle.mjs', 'text/javascript'],
};
let pictures = Buffer.alloc(0);
const server = createServer(({ url }, response) => {
  if (url === '/pictures') return response.end(pictures);
  const [path, type] = files[url] ?? [`public${url}`, { '.js': 'text/javascript', '.wasm': 'application/wasm' }[extname(url)] ?? 'application/octet-stream'];
  if (url !== '/' && !existsSync(path)) return response.writeHead(404).end();
  return response.writeHead(200, { 'content-type': type }).end(url === '/' ? path : readFileSync(path));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

/** The whole recordings in a piece of a tar file, and where the next one starts. */
function unpack(piece) {
  const recordings = [];
  let at = 0;
  while (at + 512 <= piece.length && piece[at] !== 0) {
    const text = (from, length) => piece.subarray(at + from, at + from + length).toString().replace(/\0.*$/s, '');
    const size = parseInt(text(124, 12), 8) || 0;
    const end = at + 512 + Math.ceil(size / 512) * 512;
    if (end > piece.length) break;
    if (text(0, 100).endsWith('.mp4')) recordings.push({ name: basename(text(0, 100)), video: piece.subarray(at + 512, at + 512 + size) });
    at = end;
  }
  return { recordings, length: at };
}

/** In the page: joints and face of every picture, in units of the picture's height. */
async function prepare() {
  const { FaceDetector, FilesetResolver, GestureRecognizer } = await import('/vision.mjs');
  const wasm = await FilesetResolver.forVisionTasks('/mediapipe');
  const model = (modelAssetPath) => ({ baseOptions: { modelAssetPath, delegate: 'CPU' } });
  const hands = await GestureRecognizer.createFromOptions(wasm, { ...model('/mediapipe/gesture_recognizer.task'), runningMode: 'VIDEO', numHands: 2 });
  const faces = await FaceDetector.createFromOptions(wasm, { ...model('/mediapipe/face_detector.tflite'), runningMode: 'IMAGE' });
  const round = (value) => Math.round(value * 1e4) / 1e4;
  let time = 0;
  window.read = async (width, height, fps) => {
    const pixels = new Uint8ClampedArray(await (await fetch('/pictures')).arrayBuffer());
    const size = width * height * 4;
    hands.recognizeForVideo(new ImageData(width, height), (time += 500)); // Forgets the recording before.
    return Array.from({ length: Math.floor(pixels.length / size) }, (_, index) => {
      const picture = new ImageData(pixels.subarray(index * size, (index + 1) * size), width, height);
      const { landmarks, handedness } = hands.recognizeForVideo(picture, (time += 1_000 / fps));
      const box = index % 3 === 0 && faces.detect(picture).detections[0]?.boundingBox;
      return {
        f: box ? [(box.originX + box.width / 2) / height, (box.originY + box.height / 2) / height, box.width / height].map(round) : null,
        h: landmarks.map((joints, hand) => [
          handedness[hand][0].categoryName === 'Left' ? 0 : 1,
          round(handedness[hand][0].score),
          joints.flatMap(({ x, y, z }) => [(x * width) / height, y, (z * width) / height].map(round)),
        ]),
      };
    });
  };
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.evaluate(prepare);

async function read(video) {
  const file = `${folder}/current-${worker}.mp4`;
  writeFileSync(file, video);
  try {
    const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', file]);
    let { width, height, side_data_list: extra } = JSON.parse(probe.stdout).streams[0];
    if (Math.abs(extra?.[0]?.rotation ?? 0) === 90) [width, height] = [height, width];
    const wide = Math.round((HEIGHT * width) / height / 2) * 2;
    const filter = `fps=${FPS},scale=${wide}:${HEIGHT}:flags=fast_bilinear`;
    const decoded = spawnSync('ffmpeg', ['-v', 'error', '-threads', '1', '-skip_frame', 'noref', '-i', file, '-vf', filter, '-frames:v', String(LONGEST_FRAMES), '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { maxBuffer: 1e9 });
    pictures = decoded.stdout;
    return await page.evaluate(([...size]) => window.read(...size), [wide, HEIGHT, FPS]);
  } finally {
    rmSync(file, { force: true });
  }
}

const index = await (await fetch(`${SOURCE}/view/datasets/popsign_v1_0/index.html`)).text();
const signs = [...new Set([...index.matchAll(/popsign_v1_0\/game\/([^/]+)\/index\.html/g)].map(([, sign]) => sign))].sort();
for (let pass = 0; pass < Number(passes); pass++) {
  for (const sign of signs.filter((_, position) => position % Number(workers) === Number(worker))) {
    for (const [split, count] of Object.entries(PER_PASS)) {
      const progress = (state[`${split}/${sign}`] ??= { next: 0, passes: 0 });
      if (progress.passes > pass) continue;
      const range = `bytes=${progress.next}-${progress.next + count * CLIP_BYTES}`;
      const response = await fetch(`${SOURCE}/data/${DATASET}/${split}/${sign}.tar`, { headers: { range } });
      if (response.status === 206) {
        const { recordings, length } = unpack(Buffer.from(await response.arrayBuffer()));
        for (const { name, video } of recordings) {
          // Numbers stand for the people who signed, which is what keeps them out of their own test.
          const line = { sign, split, who: /4a\.(\d+)/.exec(name)?.[1], frames: await read(video) };
          appendFileSync(`${folder}/${worker}.jsonl`, `${JSON.stringify(line)}\n`);
        }
        progress.next += length;
      }
      progress.passes = pass + 1;
      writeFileSync(stateFile, JSON.stringify(state));
    }
  }
}
await browser.close();
server.close();
