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
/** Less than this, from place and handshape together, is not a movement that could be told from an unsteady hand. */
const SMALLEST_MOVEMENT = 0.5;
/** Fast hands blur, and the model loses them for a few pictures. */
const LONGEST_LOSS_MS = 500;
/** Pictures themselves can be this far apart on a slow computer. */
const LONGEST_GAP_MS = 1_000;
/** Small paths are compared as if they were this big, or their noise would count as movement. */
const SMALLEST_REACH = 1;
/** Nobody holds their wrist at the same angle twice, or as somebody else does. Turning a hand this far costs nothing. */
const FREE_TURN = (15 * Math.PI) / 180;
/** The sign begins once the hand is this far, as a share of the furthest it goes, from where it waited. */
const SET_OFF = 0.08;
/** A still sign is judged here, after the hand has risen and before it drops. */
const HELD_FROM = 0.4;
const HELD_TO = 0.85;

interface Track {
  time: number;
  /** Which reading this was, to tell a slow computer from a lost hand. */
  reading: number;
  poses: Pose[];
}

/** Every way the readings could show a sign with this many hands. */
export function tracksOf(readings: readonly Reading[], hands: 1 | 2): Track[][] {
  if (hands === 2) {
    const track = readings.flatMap((reading, index) => {
      const both = bothHands(reading);
      return both ? [{ time: reading.time, reading: index, poses: [both.left, both.right] }] : [];
    });
    // The same sign made by somebody who leads with their other hand.
    return [track, track.map((moment) => ({ ...moment, poses: [mirrored(moment.poses[1]), mirrored(moment.poses[0])] }))];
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
    const gap = after.time - before.time;
    // On a slow computer one lost picture is a long time, most of which would have passed anyway.
    const lost = gap * (1 - 1 / Math.max(1, after.reading - before.reading));
    if (gap > LONGEST_GAP_MS || lost > LONGEST_LOSS_MS) return null;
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

/** The squared distance between two handshapes, after turning one in the picture to fit the other. */
function shapeGap(a: readonly number[], b: readonly number[], start: number) {
  let sizes = 0;
  let along = 0;
  let across = 0;
  let depth = 0;
  for (let at = start; at < start + SHAPE; at += 3) {
    const [ax, ay, az, bx, by, bz] = [a[at], a[at + 1], a[at + 2], b[at], b[at + 1], b[at + 2]];
    sizes += ax * ax + ay * ay + az * az + bx * bx + by * by + bz * bz;
    along += ax * bx + ay * by;
    across += ay * bx - ax * by;
    depth += az * bz;
  }
  const turn = Math.max(-FREE_TURN, Math.min(FREE_TURN, Math.atan2(across, along)));
  return Math.max(0, sizes - 2 * (depth + along * Math.cos(turn) + across * Math.sin(turn)));
}

/** How different two moments are: the average distance between joints, plus the distance between places. */
function momentDistance(a: readonly number[], b: readonly number[], scale: number) {
  let total = 0;
  for (let hand = 0; hand < a.length; hand += HAND) {
    const place = Math.hypot(a[hand + SHAPE] - b[hand + SHAPE], a[hand + SHAPE + 1] - b[hand + SHAPE + 1]);
    total += Math.sqrt(shapeGap(a, b, hand) / 21) + place / scale;
  }
  return total / (a.length / HAND);
}

const extents = new WeakMap<object, number>();

/** How far a movement gets from where it starts. */
export function extent(moments: readonly number[][]) {
  let furthest = extents.get(moments);
  if (furthest === undefined) {
    furthest = Math.max(...moments.map((moment) => momentDistance(moment, moments[0], SMALLEST_REACH)));
    extents.set(moments, furthest);
  }
  return furthest;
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

/** Whether the hands end up in the same place, seen from where they began. Warping can hide a missing half of a path. */
export function endsAlike(a: readonly number[][], b: readonly number[][]) {
  const shift = (moments: readonly number[][], axis: number) => moments[moments.length - 1][axis] - moments[0][axis];
  for (let at = SHAPE; at < a[0].length; at += HAND) {
    const [ax, ay, bx, by] = [shift(a, at), shift(a, at + 1), shift(b, at), shift(b, at + 1)];
    const allowed = Math.max(1, 0.4 * Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)));
    if (Math.hypot(ax - bx, ay - by) > allowed) return false;
  }
  return true;
}

export type Kind = 'held' | 'moving';
export type Problem = 'not-seen' | 'moved' | 'did-not-move';

/** How far apart the two furthest wrist positions are, in palms. */
function travel(track: readonly Track[]) {
  const wrists = track.map(({ poses: [pose] }) => pose);
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  return Math.hypot(span(wrists.map(({ x }) => x)), span(wrists.map(({ y }) => y))) / wrists[0].palm;
}

/** Turns one recording into an example, without the waiting before and after. */
export function movementFrom(readings: readonly Reading[], kind: Kind): Movement | Problem {
  const seen = readings.filter((reading) => reading.hands.length > 0);
  if (seen.length < 4 || seen.length < readings.length * 0.4) return 'not-seen';
  const hands = seen.filter((reading) => reading.hands.length === 2).length > seen.length * 0.6 ? 2 : 1;
  const tracks = tracksOf(readings, hands).filter((track) => track.length >= 4 && track.length >= readings.length * 0.4);
  if (tracks.length === 0) return 'not-seen';
  // The hand that moves makes a moving sign, even if the camera saw the resting one more often.
  const worth = kind === 'moving' ? travel : (track: Track[]) => track.length;
  const track = tracks.reduce((best, other) => (worth(other) > worth(best) ? other : best));
  return kind === 'held' ? heldFrom(track, hands) : movingFrom(track, hands);
}

function heldFrom(track: readonly Track[], hands: 1 | 2): Movement | Problem {
  const from = track[0].time;
  const length = track[track.length - 1].time - from;
  const whole = sample(track, from + length * HELD_FROM, from + length * HELD_TO, MOMENTS);
  if (!whole) return 'not-seen';
  const middle = whole[MOMENTS >> 1];
  const isStill = whole.every((moment) => {
    for (let hand = 0; hand < moment.length; hand += HAND) {
      if (Math.hypot(moment[hand + SHAPE] - middle[hand + SHAPE], moment[hand + SHAPE + 1] - middle[hand + SHAPE + 1]) > STILL_PATH) return false;
    }
    return momentDistance(moment, middle, Infinity) < STILL_SHAPE;
  });
  if (!isStill) return 'moved';
  const at = from + length * ((HELD_FROM + HELD_TO) / 2);
  const moments = sample(track, at, at, 1);
  return moments ? { hands, duration: 0, moments } : 'not-seen';
}

function movingFrom(track: readonly Track[], hands: 1 | 2): Movement | Problem {
  const from = track[0].time;
  const length = track[track.length - 1].time - from;
  const fine = MOMENTS * 2;
  const whole = sample(track, from, from + length, fine);
  if (!whole) return 'not-seen';

  const fromStart = whole.map((moment) => momentDistance(moment, whole[0], SMALLEST_REACH));
  const fromEnd = whole.map((moment) => momentDistance(moment, whole[fine - 1], SMALLEST_REACH));
  const first = Math.max(0, fromStart.findIndex((apart) => apart > Math.max(...fromStart) * SET_OFF) - 1);
  const last = Math.min(fine - 1, fromEnd.findLastIndex((apart) => apart > Math.max(...fromEnd) * SET_OFF) + 1);
  const time = (index: number) => from + (length * index) / (fine - 1);
  const moments = sample(track, time(first), time(last), MOMENTS);
  if (!moments) return 'not-seen';
  if (extent(moments) < SMALLEST_MOVEMENT) return 'did-not-move';
  return { hands, duration: time(last) - time(first), moments };
}
