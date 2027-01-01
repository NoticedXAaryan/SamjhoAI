import type { GestureRecognizer } from '@mediapipe/tasks-vision';
import { signFrom } from '@/shared/gestures';

const WASM_PATH = '/mediapipe';
const MODEL_PATH = '/mediapipe/gesture_recognizer.task';

type Delegate = 'GPU' | 'CPU';

async function load(delegate: Delegate): Promise<GestureRecognizer> {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
  return vision.GestureRecognizer.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
}

/** Recognises signs on this device. Nothing it sees is sent anywhere. */
export class SignEngine {
  private closed = false;

  private constructor(private recognizer: GestureRecognizer, private delegate: Delegate) {}

  static async start() {
    try {
      return new SignEngine(await load('GPU'), 'GPU');
    } catch {
      return new SignEngine(await load('CPU'), 'CPU');
    }
  }

  /** Some graphics drivers load the model and then fail to run it, so a failure moves to the processor once. */
  async read(video: HTMLVideoElement) {
    try {
      return signFrom(this.recognizer.recognizeForVideo(video, performance.now()).gestures);
    } catch (error) {
      if (this.delegate === 'CPU') throw error;
      this.recognizer.close();
      this.delegate = 'CPU';
      this.recognizer = await load('CPU');
      if (this.closed) this.recognizer.close();
      return null;
    }
  }

  close() {
    this.closed = true;
    this.recognizer.close();
  }
}
