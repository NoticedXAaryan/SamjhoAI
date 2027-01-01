// Imported by `scripts/train-alphabet.mjs` as well, so that training and the app measure hands the same way.

const THUMB_TIP = 4;
/** Fists differ in where the thumb rests, and U, R and V in how far apart two fingers are. */
const DISTANCES = [
  ...Array.from({ length: 16 }, (_, index) => [THUMB_TIP, index + 5]),
  [8, 12], [12, 16], [16, 20], [7, 11], [6, 10], [10, 14], [14, 18], [8, 5], [12, 9], [16, 13], [20, 17],
];

/** What the network is given: 21 joints measured in palms from the wrist, then the distances above. */
export function letterFeatures(joints: ArrayLike<number>): Float64Array {
  const features = new Float64Array(joints.length + DISTANCES.length);
  features.set(joints);
  for (const [index, [a, b]] of DISTANCES.entries()) {
    const apart = Math.hypot(joints[a * 3] - joints[b * 3], joints[a * 3 + 1] - joints[b * 3 + 1], joints[a * 3 + 2] - joints[b * 3 + 2]);
    features[joints.length + index] = 2 * apart - 1;
  }
  return features;
}
