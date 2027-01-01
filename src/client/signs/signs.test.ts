import { describe, expect, it } from 'vitest';
import type { Hand, Reading } from './hands';
import { handFrom, type Photo } from './photos.fixture';
import { SignReader } from './sign-reader';
import { learn, type TaughtSign } from './taught-signs';

const TICK_MS = 50;

/** A repeatable stand-in for the jitter of real tracking. */
function jitter(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return (state / 2_147_483_648 - 0.5) * 0.012;
  };
}

type Path = (progress: number) => { x?: number; y?: number; size?: number };

interface Performance {
  photo: Photo;
  /** Where the hand goes. Missing for a held sign. */
  path?: Path;
  /** How long the movement takes. */
  takes?: number;
  seed?: number;
  /** Another hand, moving the opposite way. */
  other?: Photo;
  left?: boolean;
  /** Milliseconds between readings. */
  tick?: number;
}

const flip = (hand: Hand): Hand => ({ side: 'left', points: hand.points.map((point) => ({ ...point, x: 1.5 - point.x })) });

/** Half a second of rest, the movement, and half a second of rest. */
function perform({ photo, path = () => ({}), takes = 1_200, seed = 1, other, left, tick = TICK_MS }: Performance, start = 0): Reading[] {
  const noise = jitter(seed);
  const readings: Reading[] = [];
  for (let time = 0; time <= takes + 1_000; time += tick) {
    const place = path(Math.min(1, Math.max(0, (time - 500) / takes)));
    const hands = [handFrom(photo, place)];
    if (other) hands.push(flip(handFrom(other, place)));
    for (const hand of hands) for (const point of hand.points) { point.x += noise(); point.y += noise(); }
    readings.push({ time: start + time, guess: null, hands: left ? hands.map(flip) : hands });
  }
  return readings;
}

const across: Path = (progress) => ({ x: progress * 0.9 });
const back: Path = (progress) => ({ x: (1 - progress) * 0.9 });
const down: Path = (progress) => ({ y: progress * 0.9 });
const circle: Path = (progress) => ({ x: 0.3 * Math.cos(progress * 2 * Math.PI), y: 0.3 * Math.sin(progress * 2 * Math.PI) });
const circleBack: Path = (progress) => circle(1 - progress);

function teach(id: string, performance: Performance): TaughtSign {
  const lesson = learn([1, 2, 3].map((seed) => perform({ ...performance, takes: (performance.takes ?? 1_200) * (0.85 + seed * 0.075), seed })));
  if ('problem' in lesson) throw new Error(lesson.problem);
  return { id, phrase: id, ...lesson };
}

function sentBy(signs: TaughtSign[], ...performances: Performance[]) {
  const reader = new SignReader();
  const sent: string[] = [];
  let start = 0;
  for (const performance of performances) {
    const readings = perform({ seed: 77, ...performance }, start);
    for (const reading of readings) {
      const result = reader.update(reading, signs);
      if (result.sent?.kind === 'taught') sent.push(result.sent.sign.id);
    }
    start = readings.at(-1)!.time + 1_500;
  }
  return sent;
}

const signs = [
  teach('victory', { photo: 'victory' }),
  teach('fist across', { photo: 'fist', path: across }),
  teach('fist back', { photo: 'fist', path: back }),
  teach('palm across', { photo: 'openPalm', path: across }),
  teach('circle', { photo: 'pointing', path: circle }),
  teach('both down', { photo: 'openPalm', other: 'openPalm', path: down }),
];

describe('taught signs', () => {
  it('recognises each sign once, and as itself', () => {
    expect(sentBy(signs, { photo: 'victory' })).toEqual(['victory']);
    expect(sentBy(signs, { photo: 'fist', path: across })).toEqual(['fist across']);
    expect(sentBy(signs, { photo: 'fist', path: back })).toEqual(['fist back']);
    expect(sentBy(signs, { photo: 'openPalm', path: across })).toEqual(['palm across']);
    expect(sentBy(signs, { photo: 'pointing', path: circle })).toEqual(['circle']);
    expect(sentBy(signs, { photo: 'openPalm', other: 'openPalm', path: down })).toEqual(['both down']);
  });

  it('does not mind speed, size or place in the picture', () => {
    for (const takes of [900, 1_600]) expect(sentBy(signs, { photo: 'fist', path: across, takes })).toEqual(['fist across']);
    const small: Path = (progress) => ({ x: 0.4 + progress * 0.45, y: 0.3, size: 0.5 });
    expect(sentBy(signs, { photo: 'fist', path: small })).toEqual(['fist across']);
  });

  it('accepts a sign made with the other hand', () => {
    expect(sentBy(signs, { photo: 'fist', path: across, left: true })).toEqual(['fist across']);
    expect(sentBy(signs, { photo: 'victory', left: true })).toEqual(['victory']);
  });

  it('ignores what it has not been taught', () => {
    expect(sentBy(signs, { photo: 'fist', path: down })).toEqual([]);
    expect(sentBy(signs, { photo: 'pointing', path: circleBack })).toEqual([]);
    expect(sentBy(signs, { photo: 'thumbUp' })).toEqual([]);
    expect(sentBy(signs, { photo: 'fist' })).toEqual([]);
  });

  it('recognises signs made one after another', () => {
    expect(sentBy(signs, { photo: 'fist', path: across }, { photo: 'fist', path: across }, { photo: 'victory' }))
      .toEqual(['fist across', 'fist across', 'victory']);
  });
});

describe('on a slow computer', () => {
  const slow = { photo: 'fist', path: across, tick: 550 } as const;

  it('still learns a sign, and recognises it', () => {
    const sign = teach('slow', slow);
    expect(sentBy([sign], slow)).toEqual(['slow']);
    expect(sentBy(signs, slow)).toEqual(['fist across']);
  });

  it('does not invent the movement of a hand that was out of view', () => {
    const hidden = perform({ photo: 'fist', path: across })
      .map((reading) => (reading.time > 700 && reading.time < 1_500 ? { ...reading, hands: [] } : reading));
    expect(learn([hidden, hidden, hidden])).toHaveProperty('problem', expect.stringContaining('not in view'));
  });
});

describe('learn', () => {
  it('asks again when there was no hand, or the examples disagree', () => {
    const empty = perform({ photo: 'fist' }).map((reading) => ({ ...reading, hands: [] }));
    expect(learn([empty, empty, empty])).toHaveProperty('problem', expect.stringContaining('not in view'));
    expect(learn([perform({ photo: 'fist', path: across }), perform({ photo: 'fist', path: back }), perform({ photo: 'fist', path: down })]))
      .toHaveProperty('problem', expect.stringContaining('too different'));
  });
});
