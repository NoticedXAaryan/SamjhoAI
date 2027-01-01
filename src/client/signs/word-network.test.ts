import { describe, expect, it } from 'vitest';
import type { Reading } from './hands';
import { WordNetwork } from './word-network';
// Joints of three people signing, none of whom the network was trained on. From PopSign ASL v1.0, CC BY 4.0.
import recordings from './word-recordings.json';

const readingsOf = ({ frames }: (typeof recordings)[number], flip = false): Reading[] => frames.map(({ face, hands }, index) => ({
  time: (index * 1000) / 12,
  guess: null,
  face: face ? { x: flip ? 1 - face[0] : face[0], y: face[1], width: face[2] } : undefined,
  hands: hands.map(({ side, joints }) => ({
    side: (side === 'left') !== flip ? 'left' : 'right',
    points: Array.from({ length: 21 }, (_, joint) => ({
      x: flip ? 1 - joints[joint * 3] : joints[joint * 3], y: joints[joint * 3 + 1], z: joints[joint * 3 + 2],
    })),
  })),
}));

describe('ASL words', async () => {
  const network = await WordNetwork.asl();

  it.each(recordings)('reads $word', (recording) => {
    const [best] = network.read(readingsOf(recording));
    expect(best.word).toBe(recording.word);
    expect(best.chance).toBeGreaterThan(0.5);
  });

  it('reads left-handed signers just as well', () => {
    for (const recording of recordings) {
      const [right, left] = [false, true].map((flip) => network.read(readingsOf(recording, flip))[0]);
      expect(left.word).toBe(recording.word);
      expect(left.chance).toBeCloseTo(right.chance, 2);
    }
  });

  it('says nothing about hands it hardly saw', () => {
    expect(network.read(readingsOf(recordings[0]).filter(({ hands }) => hands.length > 0).slice(0, 2))).toEqual([]);
  });

  it('knows 250 words, each once', () => {
    expect(new Set(network.words).size).toBe(250);
  });
});
