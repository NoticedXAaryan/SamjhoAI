// Imported by `models/asl-words/features.mjs` as well, so that training and the app measure signs the same way.

/** In units of the picture's height, in every direction. */
export interface Face {
  x: number;
  y: number;
  width: number;
}

interface SeenHand {
  side: 'left' | 'right';
  points: { x: number; y: number; z: number }[];
}

export interface WordFrame {
  time: number;
  hands: SeenHand[];
  face: Face | null;
}

/** A sign is looked at in this many evenly spaced moments, however long it took. */
export const STEPS = 32;
const TIPS = [4, 8, 12];
const PER_HAND = 63 + 2 * (1 + TIPS.length) + 2;
/** Numbers per moment: both hands, then how long the sign took and whether the face was seen. */
export const WIDTH = PER_HAND * 2 + 2;
/** Shorter than this is not a sign but a glimpse of a hand. */
const FEWEST_FRAMES = 3;

type Joints = Float32Array;
interface Moment {
  time: number;
  joints: Joints;
}

const WRIST = 0;
const KNUCKLE = 9 * 3;

function jointsOf({ points }: SeenHand, flip: boolean) {
  const joints = new Float32Array(63);
  points.forEach(({ x, y, z }, index) => joints.set([flip ? -x : x, y, z], index * 3));
  return joints;
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

function travel(track: Moment[]) {
  let sum = 0;
  for (let index = 1; index < track.length; index++) {
    const [a, b] = [track[index - 1].joints, track[index].joints];
    sum += Math.hypot(a[WRIST] - b[WRIST], a[WRIST + 1] - b[WRIST + 1]);
  }
  return sum;
}

/** The two hands apart, the busier one first and always as a right hand, so that left-handed signing looks the same. */
function tracksOf(frames: readonly WordFrame[]) {
  const sides: Record<'left' | 'right', WordFrame[]> = { left: [], right: [] };
  for (const frame of frames) {
    const [first, second] = frame.hands;
    if (!first) continue;
    if (!second) {
      sides[first.side].push({ ...frame, hands: [first] });
      continue;
    }
    // The camera faces the signer, so their left hand is on the right of the picture.
    const firstIsLeft = first.side === second.side ? first.points[0].x > second.points[0].x : first.side === 'left';
    sides.left.push({ ...frame, hands: [firstIsLeft ? first : second] });
    sides.right.push({ ...frame, hands: [firstIsLeft ? second : first] });
  }
  const trackOf = (side: 'left' | 'right', flip: boolean) => sides[side].map(({ time, hands }) => ({ time, joints: jointsOf(hands[0], flip) }));
  const weight = (side: 'left' | 'right') => travel(trackOf(side, false)) + sides[side].length * 0.02;
  const leftLeads = weight('left') > weight('right');
  return { flip: leftLeads, main: trackOf(leftLeads ? 'left' : 'right', leftLeads), other: trackOf(leftLeads ? 'right' : 'left', leftLeads) };
}

/** The hand at a moment between two pictures, and whether it was really seen about then. */
function at(track: Moment[], time: number, near: number): { joints: Joints; seen: boolean } | null {
  if (track.length === 0) return null;
  let next = track.findIndex((moment) => moment.time >= time);
  if (next === -1) next = track.length - 1;
  const [before, after] = [track[Math.max(0, next - 1)], track[next]];
  const share = after.time === before.time ? 1 : Math.min(1, Math.max(0, (time - before.time) / (after.time - before.time)));
  return {
    joints: before.joints.map((value, index) => value + (after.joints[index] - value) * share),
    seen: Math.min(Math.abs(before.time - time), Math.abs(after.time - time)) <= near,
  };
}

/** What the network is given for one sign, or null if the hands were hardly seen. */
export function wordFeatures(frames: readonly WordFrame[]): Float32Array | null {
  const seen = frames.filter(({ hands }) => hands.length > 0);
  if (seen.length < FEWEST_FRAMES) return null;
  const { flip, main, other } = tracksOf(seen);
  const from = seen[0].time;
  const length = Math.max(1, seen[seen.length - 1].time - from);
  const near = Math.max(120, (length / seen.length) * 1.5);

  const faces = frames.flatMap(({ face }) => face ?? []);
  const middle = main[main.length >> 1].joints;
  const palm = Math.hypot(middle[KNUCKLE] - middle[0], middle[KNUCKLE + 1] - middle[1], middle[KNUCKLE + 2] - middle[2]);
  // A head hardly moves during one sign. Without one, the hand's own place has to do.
  const face = faces.length > 0
    ? { x: median(faces.map(({ x }) => x)) * (flip ? -1 : 1), y: median(faces.map(({ y }) => y)), width: median(faces.map(({ width }) => width)) }
    : { x: middle[0], y: middle[1], width: palm * 1.5 };

  const features = new Float32Array(STEPS * WIDTH);
  for (let step = 0; step < STEPS; step++) {
    const time = from + (length * step) / (STEPS - 1);
    for (const [index, track] of [main, other].entries()) {
      const hand = at(track, time, near);
      if (hand?.seen) writeHand(features, step * WIDTH + index * PER_HAND, hand.joints, face);
    }
    features[step * WIDTH + PER_HAND * 2] = Math.log(length / 1_000);
    features[step * WIDTH + PER_HAND * 2 + 1] = faces.length > 0 ? 1 : 0;
  }
  return features;
}

function writeHand(features: Float32Array, start: number, joints: Joints, face: Face) {
  const palm = Math.max(0.01, Math.hypot(joints[KNUCKLE] - joints[0], joints[KNUCKLE + 1] - joints[1], joints[KNUCKLE + 2] - joints[2]));
  let index = start;
  for (let value = 0; value < 63; value++) features[index++] = (joints[value] - joints[value % 3]) / palm;
  for (const joint of [WRIST, ...TIPS]) {
    features[index++] = (joints[joint * 3] - face.x) / face.width / 2;
    features[index++] = (joints[joint * 3 + 1] - face.y) / face.width / 2;
  }
  features[index++] = Math.log(palm / face.width);
  features[index] = 1;
}
