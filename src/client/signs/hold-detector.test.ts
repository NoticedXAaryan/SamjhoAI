import { describe, expect, it } from 'vitest';
import { HOLD_MS, HoldDetector } from './hold-detector';

describe('HoldDetector', () => {
  /** Feeds what the camera saw, one reading every `step` ms, and returns when signs were sent. */
  function watch(step: number, seen: (time: number) => string | null, until = 6_000) {
    const detector = new HoldDetector();
    const sent: number[] = [];
    for (let time = 0; time <= until; time += step) if (detector.update(seen(time), time).send) sent.push(time);
    return sent;
  }

  it('sends a held sign once, after the same time at any speed', () => {
    expect(watch(10, () => 'yes')).toEqual([HOLD_MS]);
    expect(watch(200, () => 'yes')).toEqual([HOLD_MS]);
  });

  it('sends it again only after the hand has been lowered', () => {
    expect(watch(100, (time) => (time >= 2_000 && time < 3_000 ? null : 'yes'))).toHaveLength(2);
  });

  it('forgives a moment of lost recognition', () => {
    expect(watch(100, (time) => (time === 400 ? null : 'yes'))).toEqual([HOLD_MS]);
  });

  it('sends nothing for hands that keep moving', () => {
    expect(watch(100, (time) => ['yes', 'no', null][Math.floor(time / 400) % 3])).toEqual([]);
  });
});
