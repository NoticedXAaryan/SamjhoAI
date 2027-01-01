import { signFrom } from '@/shared/gestures';
import type { Reading } from './hands';
import type { HandsFound, WorkerAnswer } from './sign-worker';

/** Plenty for the model, which works on a small picture anyway. */
const FRAME_HEIGHT = 480;
/** Long enough for the worker to move from the graphics chip to the processor. */
const LONGEST_READ_MS = 15_000;

/** Reads hands on this device. Nothing it sees is sent anywhere. */
export class SignEngine {
  private waiting: { resolve: (result: HandsFound) => void; reject: (error: Error) => void } | null = null;

  private constructor(private readonly worker: Worker) {
    worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      if (data.type === 'hands') this.waiting?.resolve(data.result);
      if (data.type === 'failed') this.waiting?.reject(new Error(data.reason));
    };
    worker.onerror = (event) => this.waiting?.reject(new Error(event.message || 'The worker stopped.'));
  }

  /** Aborting stops the worker, also while it is still loading. */
  static start(signal: AbortSignal) {
    return new Promise<SignEngine>((resolve, reject) => {
      signal.throwIfAborted();
      const worker = new Worker(new URL('./sign-worker.ts', import.meta.url));
      const fail = (reason: string) => {
        worker.terminate();
        reject(new Error(reason));
      };
      signal.addEventListener('abort', () => fail('Stopped.'), { once: true });
      worker.onerror = (event) => fail(event.message || 'The worker could not start.');
      worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
        if (data.type === 'ready') resolve(new SignEngine(worker));
        if (data.type === 'failed') fail(data.reason);
      };
    });
  }

  async read(video: HTMLVideoElement, findFace = false): Promise<Reading> {
    const time = performance.now();
    const aspect = video.videoWidth / video.videoHeight;
    const height = Math.min(FRAME_HEIGHT, video.videoHeight);
    const frame = await createImageBitmap(video, { resizeHeight: height, resizeWidth: Math.round(height * aspect) });
    const { landmarks, handedness, gestures, face } = await this.ask(frame, time, findFace);
    return {
      time,
      guess: signFrom(gestures),
      face: face && { x: face.x / height, y: face.y / height, width: face.width / height },
      hands: landmarks.map((points, index) => ({
        side: handedness[index][0].categoryName === 'Left' ? 'left' : 'right',
        // One unit is the height of the picture in every direction.
        points: points.map(({ x, y, z }) => ({ x: x * aspect, y, z: z * aspect })),
      })),
    };
  }

  private ask(frame: ImageBitmap, time: number, findFace: boolean) {
    let timer: ReturnType<typeof setTimeout>;
    return new Promise<HandsFound>((resolve, reject) => {
      this.waiting = { resolve, reject };
      timer = setTimeout(() => reject(new Error('The worker did not answer.')), LONGEST_READ_MS);
      this.worker.postMessage({ frame, time, findFace }, [frame]);
    }).finally(() => clearTimeout(timer));
  }
}
