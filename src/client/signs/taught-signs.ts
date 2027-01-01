import type { Reading } from './hands';
import { distance, endsAlike, extent, MOMENTS, sample, tracksOf, type Movement, type Problem } from './movement';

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
/** How loosely a sign may fit. Moving signs need to be tighter: talking hands move too. */
const TOLERANCES = { held: [0.3, 0.34], moving: [0.22, 0.3] } as const;
/** A movement this much smaller or larger than an example is another sign, or none. */
const SIMILAR_EXTENT = 0.7;
/** Signed again, a sign may be this much faster or slower than its examples. */
const SPEEDS = [0.7, 1, 1.4];
/** Lengths of time are rounded to this, so that signs of similar length share the same samples. */
const LENGTH_STEP_MS = 80;
/** The oldest reading that matching ever looks at. */
export const MEMORY_MS = 4_500;

export type Lesson = Pick<TaughtSign, 'tolerance' | 'examples'> | { problem: string };

const problems: Record<Problem, string> = {
  'not-seen': 'Your hand was hard to see.',
  moved: 'Your hand moved. If that is part of the sign, choose “It moves”.',
  'did-not-move': 'Your hand did not move. If that is the sign, choose “It is held still”.',
};
const TOO_DIFFERENT = 'Those were too different from each other. Make the sign the same way each time.';

export const describeProblem = (problem: Problem) => problems[problem];

/** Learns a sign from separate examples of it. */
export function learn(examples: readonly Movement[]): Lesson {
  const [first] = examples;
  if (examples.some((example) => example.hands !== first.hands)) return { problem: TOO_DIFFERENT };
  let varied = 0;
  for (const [index, a] of examples.entries()) {
    for (const b of examples.slice(index + 1)) varied = Math.max(varied, distance(a.moments, b.moments));
  }
  if (varied > MOST_VARIED) return { problem: TOO_DIFFERENT };
  const [tightest, loosest] = TOLERANCES[first.duration === 0 ? 'held' : 'moving'];
  return { examples: [...examples], tolerance: Math.min(loosest, Math.max(tightest, varied * 1.5)) };
}

export interface Match {
  sign: TaughtSign;
  /** Below 1 is within the sign's tolerance. 0 is identical. */
  strain: number;
  /** How much there is to the sign. A short, small one fits inside many others, so it has to fit better. */
  weight: number;
}

export const fitsBetter = (a: Match, b: Match | null) => !b || a.strain / a.weight < b.strain / b.weight;

/** The taught sign, among those held still, that the hands are making right now. */
export function matchStill(signs: readonly TaughtSign[], reading: Reading): Match | null {
  // Two hands first: one of them may look like a sign made with one.
  for (const hands of [2, 1] as const) {
    // `sample` needs two moments to stand between, and here they are the same one.
    const poses = tracksOf([reading, reading], hands).map((track) => sample(track, reading.time, reading.time, 1));
    let best: Match | null = null;
    for (const sign of signs) {
      for (const example of sign.examples) {
        if (example.duration > 0 || example.hands !== hands) continue;
        for (const pose of poses) {
          if (!pose) continue;
          const match = { sign, strain: distance(pose, example.moments) / sign.tolerance, weight: 1 };
          if (match.strain < 1 && fitsBetter(match, best)) best = match;
        }
      }
    }
    if (best) return best;
  }
  return null;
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
          if (!moments) continue;
          const [seen, known] = [extent(moments), extent(example.moments)];
          if (Math.min(seen, known) < Math.max(seen, known) * SIMILAR_EXTENT || !endsAlike(moments, example.moments)) continue;
          const strain = distance(moments, example.moments, sign.tolerance) / sign.tolerance;
          const match = { sign, strain, weight: example.duration * known };
          if (strain < 1 && fitsBetter(match, best)) best = match;
        }
      }
    }
  }
  return best;
}
