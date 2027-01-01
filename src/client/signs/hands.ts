import type { HandSign } from '@/shared/gestures';
import type { Face } from './word-features';

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Hand {
  side: 'left' | 'right';
  /** MediaPipe's 21 joints. 0 is the wrist, 9 the knuckle of the middle finger. */
  points: Point[];
}

/** What one camera picture showed. */
export interface Reading {
  time: number;
  hands: Hand[];
  /** The built-in handshape, if it is one of the seven. */
  guess: { sign: HandSign; score: number } | null;
  /** Only looked for now and then, and only to read words: many differ in where they are made. */
  face?: Face | null;
}

const WRIST = 0;
const MIDDLE_KNUCKLE = 9;
/** Depth is a guess from a flat picture, so it counts for less. */
const DEPTH_WEIGHT = 0.5;
/** Numbers in a handshape: three for each joint. */
export const SHAPE = 63;
/** A handshape, then where the wrist is. */
export const HAND = SHAPE + 2;

/** One hand, without regard to its distance from the camera. */
export interface Pose {
  shape: number[];
  x: number;
  y: number;
  palm: number;
}

export function poseOf({ points }: Hand): Pose {
  const wrist = points[WRIST];
  const knuckle = points[MIDDLE_KNUCKLE];
  const palm = Math.max(0.01, Math.hypot(knuckle.x - wrist.x, knuckle.y - wrist.y, knuckle.z - wrist.z));
  return {
    shape: points.flatMap((point) => [
      (point.x - wrist.x) / palm,
      (point.y - wrist.y) / palm,
      ((point.z - wrist.z) / palm) * DEPTH_WEIGHT,
    ]),
    x: wrist.x,
    y: wrist.y,
    palm,
  };
}

/** The same pose made with the other hand, so that a sign can be made with either. */
export function mirrored(pose: Pose): Pose {
  return { ...pose, x: -pose.x, shape: pose.shape.map((value, index) => (index % 3 === 0 ? -value : value)) };
}

/** Tells two hands apart even when the model gives both the same side. */
export function bothHands({ hands }: Reading): { left: Pose; right: Pose } | null {
  if (hands.length < 2) return null;
  const [a, b] = hands;
  // The camera faces the signer, so their left hand is on the right of the picture.
  const aIsLeft = a.side === b.side ? a.points[WRIST].x > b.points[WRIST].x : a.side === 'left';
  return aIsLeft ? { left: poseOf(a), right: poseOf(b) } : { left: poseOf(b), right: poseOf(a) };
}
