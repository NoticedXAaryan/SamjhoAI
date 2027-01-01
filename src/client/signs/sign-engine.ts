import { signFrom } from '@/shared/gestures';
import type { Reading } from './hands';
import type { HandsFound, WorkerAnswer } from './sign-worker';

/** Plenty for the model, which works on a small picture anyway. */
const FRAME_HEIGHT = 480;

/** Reads hands on this device. Nothing it sees is sent anywhere. */
export class SignEngine {
  private waiting: { resolve: (result: HandsFound) => void; reject: (error: Error) => void } | null = null;

  private constructor(private readonly worker: Worker) {
    worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      if (data.type === 'hands') this.waiting?.resolve(data.result);
      if (data.type === 'failed') this.waiting?.reject(new Error(data.reason));
    };
  }

  static start() {
    const worker = new Worker(new URL('./sign-worker.ts', import.meta.url));
    return new Promise<SignEngine>((resolve, reject) => {
      const fail = (reason: string) => {
        worker.terminate();
        reject(new Error(reason));
      };
      worker.onerror = (event) => fail(event.message || 'The worker could not start.');
      worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
        if (data.type === 'ready') resolve(new SignEngine(worker));
        if (data.type === 'failed') fail(data.reason);
      };
    });
  }

  async read(video: HTMLVideoElement): Promise<Reading> {
    const time = performance.now();
    const aspect = video.videoWidth / video.videoHeight;
    const height = Math.min(FRAME_HEIGHT, video.videoHeight);
    const frame = await createImageBitmap(video, { resizeHeight: height, resizeWidth: Math.round(height * aspect) });
    const { landmarks, handedness, gestures } = await new Promise<HandsFound>((resolve, reject) => {
      this.waiting = { resolve, reject };
      this.worker.postMessage({ frame, time }, [frame]);
    });
    return {
      time,
      guess: signFrom(gestures),
      hands: landmarks.map((points, index) => ({
        side: handedness[index][0].categoryName === 'Left' ? 'left' : 'right',
        // One unit is the height of the picture in every direction.
        points: points.map(({ x, y, z }) => ({ x: x * aspect, y, z: z * aspect })),
      })),
    };
  }

  close() {
    this.worker.terminate();
  }
}
