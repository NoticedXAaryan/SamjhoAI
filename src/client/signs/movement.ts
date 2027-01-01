import { bothHands, HAND, mirrored, poseOf, SHAPE, type Pose, type Reading } from './hands';

/**
 * Signs as movements. A movement is a few evenly spaced moments, each holding
 * the handshapes and where the hands were, in units of the signer's palm. That
 * makes it independent of camera distance, place in the picture and speed.
 */
export interface Movement {
  hands: 1 | 2;
  /** Milliseconds from start to end. Zero for a sign that is held still. */
  duration: number;
  /** One moment for a still sign, otherwise `MOMENTS`. Each is `HAND` numbers per hand. */
  moments: number[][];
}

export const MOMENTS = 16;
/** How far apart in time the two being compared may drift, in moments. */
const WARP = 4;
/** Movement smaller than this, in palms, is a held sign and not a path. */
const STILL_PATH = 0.6;
const STILL_SHAPE = 0.25;
/** Fast hands blur, and the model loses them for a few pictures. */
const LONGEST_LOSS_MS = 500;
/** Pictures themselves can be this far apart on a slow computer. */
const LONGEST_GAP_MS = 1_000;
/** Small paths are compared as if they were this big, or their noise would count as movement. */
const SMALLEST_REACH = 1.5;

interface Track {
  time: number;
  /** Which reading this was, to tell a slow computer from a lost hand. */
  reading: number;
  poses: Pose[];
}

/** Every way the readings could show a sign with this many hands. */
export function tracksOf(readings: readonly Reading[], hands: 1 | 2): Track[][] {
  if (hands === 2) {
    return [readings.flatMap((reading, index) => {
      const both = bothHands(reading);
      return both ? [{ time: reading.time, reading: index, poses: [both.left, both.right] }] : [];
    })];
  }
  return (['right', 'left'] as const).map((side) => readings.flatMap((reading, index) => {
    const hand = reading.hands.find((candidate) => candidate.side === side);
    return hand ? [{ time: reading.time, reading: index, poses: [side === 'left' ? mirrored(poseOf(hand)) : poseOf(hand)] }] : [];
  }));
}

/** Evenly spaced moments between two times, or null if the hands were missing for too long. */
export function sample(track: readonly Track[], from: number, to: number, count: number): number[][] | null {
  if (track.length < 2) return null;
  const moments: { poses: Pose[] }[] = [];
  let next = 1;
  for (let index = 0; index < count; index++) {
    const time = count === 1 ? to : from + ((to - from) * index) / (count - 1);
    while (next < track.length - 1 && track[next].time < time) next++;
    const before = track[next - 1];
    const after = track[next];
    const wasLost = after.reading > before.reading + 1;
    if (after.time - before.time > (wasLost ? LONGEST_LOSS_MS : LONGEST_GAP_MS)) return null;
    if (before.time - time > LONGEST_LOSS_MS / 2 || time - after.time > LONGEST_LOSS_MS / 2) return null;
    const share = Math.min(1, Math.max(0, (time - before.time) / (after.time - before.time || 1)));
    moments.push({ poses: before.poses.map((pose, hand) => between(pose, after.poses[hand], share)) });
  }
  return centred(moments.map(({ poses }) => poses));
}

function between(a: Pose, b: Pose, share: number): Pose {
  const mix = (from: number, to: number) => from + (to - from) * share;
  return {
    shape: a.shape.map((value, index) => mix(value, b.shape[index])),
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    palm: mix(a.palm, b.palm),
  };
}

/** Positions measured from the middle of the whole movement. */
function centred(moments: Pose[][]): number[][] {
  const poses = moments.flat();
  const mean = (pick: (pose: Pose) => number) => poses.reduce((sum, pose) => sum + pick(pose), 0) / poses.length;
  const [x, y, palm] = [mean((pose) => pose.x), mean((pose) => pose.y), mean((pose) => pose.palm)];
  return moments.map((moment) => moment.flatMap((pose) => [...pose.shape, (pose.x - x) / palm, (pose.y - y) / palm]));
}

function reach(moments: readonly number[][]) {
  let furthest = SMALLEST_REACH;
  for (const moment of moments) {
    for (let at = SHAPE; at < moment.length; at += HAND) furthest = Math.max(furthest, Math.hypot(moment[at], moment[at + 1]));
  }
  return furthest;
}

/** How different two moments are: the average distance between joints, plus the distance between places. */
function momentDistance(a: readonly number[], b: readonly number[], scale: number) {
  let total = 0;
  for (let hand = 0; hand < a.length; hand += HAND) {
    let shape = 0;
    for (let index = hand; index < hand + SHAPE; index++) shape += (a[index] - b[index]) ** 2;
    const place = Math.hypot(a[hand + SHAPE] - b[hand + SHAPE], a[hand + SHAPE + 1] - b[hand + SHAPE + 1]);
    total += Math.sqrt(shape / 21) + place / scale;
  }
  return total / (a.length / HAND);
}

/**
 * Zero for identical movements, and about one for unrelated ones. Lets one run
 * ahead of the other a little (dynamic time warping), because nobody signs at an
 * even pace. Returns infinity early when the answer could not be below `limit`.
 */
export function distance(a: readonly number[][], b: readonly number[][], limit = Infinity): number {
  const size = a.length;
  if (size !== b.length || a[0].length !== b[0].length) return Infinity;
  const scale = Math.max(reach(a), reach(b));
  if (size === 1) return momentDistance(a[0], b[0], scale);

  const glance = [0, size >> 1, size - 1].reduce((sum, at) => sum + momentDistance(a[at], b[at], scale), 0) / 3;
  if (glance > limit * 2.5) return Infinity;

  let previous = Array<number>(size + 1).fill(Infinity);
  previous[0] = 0;
  for (let i = 1; i <= size; i++) {
    const row = Array<number>(size + 1).fill(Infinity);
    for (let j = Math.max(1, i - WARP); j <= Math.min(size, i + WARP); j++) {
      const cost = momentDistance(a[i - 1], b[j - 1], scale);
      // A diagonal step moves on in both, so it counts twice and no path is cheaper for being short.
      row[j] = Math.min(previous[j] + cost, row[j - 1] + cost, previous[j - 1] + 2 * cost);
    }
    // Costs only ever add up, so a row that is already too dear cannot be rescued.
    if (Math.min(...row) > limit * 2 * size) return Infinity;
    previous = row;
  }
  return previous[size] / (2 * size);
}

/** Turns one recorded example into a movement, without the waiting before and after. */
export function movementFrom(readings: readonly Reading[]): Movement | null {
  const seen = readings.filter((reading) => reading.hands.length > 0);
  if (seen.length < 4 || seen.length < readings.length * 0.4) return null;
  const hands = seen.filter((reading) => reading.hands.length === 2).length > seen.length * 0.6 ? 2 : 1;
  const track = tracksOf(readings, hands).reduce((longest, other) => (other.length > longest.length ? other : longest));
  if (track.length < 4) return null;

  const from = track[0].time;
  const to = track[track.length - 1].time;
  const fine = MOMENTS * 2;
  const whole = sample(track, from, to, fine);
  if (!whole) return null;

  const middle = whole[fine >> 1];
  const isStill = whole.slice(fine >> 2, -(fine >> 2)).every((moment) => {
    for (let hand = 0; hand < moment.length; hand += HAND) {
      if (Math.hypot(moment[hand + SHAPE] - middle[hand + SHAPE], moment[hand + SHAPE + 1] - middle[hand + SHAPE + 1]) > STILL_PATH) return false;
    }
    return momentDistance(moment, middle, Infinity) < STILL_SHAPE;
  });
  const steps = whole.slice(1).map((moment, index) => momentDistance(moment, whole[index], SMALLEST_REACH));
  if (isStill) {
    const at = from + (to - from) / 2;
    const moment = sample(track, at, at, 1);
    return moment && { hands, duration: 0, moments: moment };
  }

  const busy = Math.max(...steps) * 0.2;
  const first = steps.findIndex((step) => step > busy);
  const last = steps.findLastIndex((step) => step > busy) + 1;
  const time = (index: number) => from + ((to - from) * index) / (fine - 1);
  const moments = sample(track, time(first), time(last), MOMENTS);
  return moments && { hands, duration: time(last) - time(first), moments };
}
