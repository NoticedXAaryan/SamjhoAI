import type { Reading } from './hands';
import { distance, MOMENTS, movementFrom, sample, tracksOf, type Movement } from './movement';

/** A sign somebody has shown to the camera, from any sign language or none. */
export interface TaughtSign {
  id: string;
  phrase: string;
  /** Movements closer to an example than this are the same sign. */
  tolerance: number;
  examples: Movement[];
}

export const EXAMPLES = 3;
/** Examples further apart than this cannot be the same sign. */
const MOST_VARIED = 0.5;
const TIGHTEST = 0.22;
const LOOSEST = 0.34;
/** Signed again, a sign may be this much faster or slower than its examples. */
const SPEEDS = [0.7, 1, 1.4];
/** Lengths of time are rounded to this, so that signs of similar length share the same samples. */
const LENGTH_STEP_MS = 80;
/** The oldest reading that matching ever looks at. */
export const MEMORY_MS = 4_500;

export type Lesson = Pick<TaughtSign, 'tolerance' | 'examples'> | { problem: string };

export const NOT_SEEN = 'Your hand was not in view the whole time. Move back a little and try again.';

/** Learns a sign from separate recordings of it. */
export function learn(takes: readonly (readonly Reading[])[]): Lesson {
  const examples = takes.map(movementFrom);
  if (!examples.every((example) => example !== null)) {
    return { problem: NOT_SEEN };
  }
  const [first] = examples;
  if (examples.some((example) => example.hands !== first.hands || (example.duration === 0) !== (first.duration === 0))) {
    return { problem: 'Those were too different from each other. Make the sign the same way each time.' };
  }
  let varied = 0;
  for (const [index, a] of examples.entries()) {
    for (const b of examples.slice(index + 1)) varied = Math.max(varied, distance(a.moments, b.moments));
  }
  if (varied > MOST_VARIED) {
    return { problem: 'Those were too different from each other. Make the sign the same way each time.' };
  }
  return { examples, tolerance: Math.min(LOOSEST, Math.max(TIGHTEST, varied * 1.5)) };
}

export interface Match {
  sign: TaughtSign;
  /** Below 1 is within the sign's tolerance. 0 is identical. */
  strain: number;
}

const closer = (a: Match | null, b: Match) => (!a || b.strain < a.strain ? b : a);

/** The taught sign, among those held still, that the hands are making right now. */
export function matchStill(signs: readonly TaughtSign[], reading: Reading): Match | null {
  let best: Match | null = null;
  // `sample` needs two moments to stand between, and here they are the same one.
  const poses = ([1, 2] as const).map((hands) => tracksOf([reading, reading], hands)
    .map((track) => sample(track, reading.time, reading.time, 1)));
  for (const sign of signs) {
    for (const example of sign.examples) {
      if (example.duration > 0) continue;
      for (const pose of poses[example.hands - 1]) {
        if (pose) best = closer(best, { sign, strain: distance(pose, example.moments) / sign.tolerance });
      }
    }
  }
  return best && best.strain < 1 ? best : null;
}

/** The taught sign, among those that move, that has just been finished. */
export function matchMoving(signs: readonly TaughtSign[], readings: readonly Reading[]): Match | null {
  const now = readings.at(-1)?.time;
  if (now === undefined) return null;
  let best: Match | null = null;
  const tracks = { 1: tracksOf(readings, 1), 2: tracksOf(readings, 2) };
  const samples = new Map<string, (number[][] | null)[]>();
  const endingNow = (hands: 1 | 2, length: number) => {
    const key = `${hands}:${length}`;
    let found = samples.get(key);
    if (!found) samples.set(key, found = tracks[hands].map((track) => sample(track, now - length, now, MOMENTS)));
    return found;
  };
  for (const sign of signs) {
    for (const example of sign.examples) {
      if (example.duration === 0) continue;
      for (const speed of SPEEDS) {
        const length = Math.round((example.duration * speed) / LENGTH_STEP_MS) * LENGTH_STEP_MS;
        for (const moments of endingNow(example.hands, length)) {
          // Nothing worse than the best so far matters, which ends most comparisons at a glance.
          const limit = sign.tolerance * Math.min(1, best?.strain ?? 1);
          if (moments) best = closer(best, { sign, strain: distance(moments, example.moments, limit) / sign.tolerance });
        }
      }
    }
  }
  return best && best.strain < 1 ? best : null;
}
