import { FilesetResolver, GestureRecognizer, type GestureRecognizerResult } from '@mediapipe/tasks-vision';

/**
 * Finds hands in camera frames away from the page's own thread, so that
 * recognising signs never makes the video or the controls stutter.
 */
export type WorkerAnswer = { type: 'ready' } | { type: 'failed'; reason: string } | { type: 'hands'; result: HandsFound };
export type HandsFound = Pick<GestureRecognizerResult, 'landmarks' | 'handedness' | 'gestures'>;

const worker = self as unknown as {
  onmessage: (event: MessageEvent<{ frame: ImageBitmap; time: number }>) => void;
  postMessage: (answer: WorkerAnswer) => void;
};

/** Even a modest graphics chip searches an empty picture faster than this. Software pretending to be one does not. */
const SLOW_MS = 50;

async function load(delegate: 'GPU' | 'CPU') {
  return GestureRecognizer.createFromOptions(await FilesetResolver.forVisionTasks('/mediapipe'), {
    baseOptions: { modelAssetPath: '/mediapipe/gesture_recognizer.task', delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
}

let recognizer: GestureRecognizer;
let onProcessor = false;

async function moveToProcessor() {
  recognizer?.close();
  recognizer = await load('CPU');
  onProcessor = true;
}

/** Chooses between graphics chip and processor before anybody signs, and gets slow first runs out of the way. */
async function start() {
  try {
    recognizer = await load('GPU');
    const blank = new OffscreenCanvas(640, 480);
    blank.getContext('2d')!.fillRect(0, 0, 640, 480);
    let fastest = Infinity;
    for (let run = 0; run < 4; run++) {
      const started = performance.now();
      recognizer.recognizeForVideo(blank, started);
      fastest = Math.min(fastest, performance.now() - started);
    }
    if (fastest < SLOW_MS) return;
  } catch {
    // No usable graphics chip.
  }
  await moveToProcessor();
}

async function read(frame: ImageBitmap, time: number): Promise<HandsFound> {
  try {
    const { landmarks, handedness, gestures } = recognizer.recognizeForVideo(frame, time);
    return { landmarks, handedness, gestures };
  } catch (error) {
    // Graphics drivers can fail later, for example when a laptop changes chips.
    if (onProcessor) throw error;
    await moveToProcessor();
    return { landmarks: [], handedness: [], gestures: [] };
  } finally {
    frame.close();
  }
}

const fail = (error: unknown) => worker.postMessage({ type: 'failed', reason: String(error) });

worker.onmessage = ({ data }) => {
  read(data.frame, data.time).then((result) => worker.postMessage({ type: 'hands', result }), fail);
};

start().then(() => worker.postMessage({ type: 'ready' }), fail);
