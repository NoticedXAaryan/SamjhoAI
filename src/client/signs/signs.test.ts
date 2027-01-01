import { describe, expect, it } from 'vitest';
import { HAND_SIGNS } from '@/shared/gestures';
import type { Hand, Reading } from './hands';
import { handFrom, type Photo } from './photos.fixture';
import { SignReader } from './sign-reader';
import { movementFrom, type Kind, type Movement } from './movement';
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

function examples(kind: Kind, ...takes: Reading[][]) {
  return takes.map((take) => {
    const example = movementFrom(take, kind);
    if (typeof example === 'string') throw new Error(example);
    return example;
  });
}

function teach(id: string, performance: Performance): TaughtSign {
  const takes = [1, 2, 3].map((seed) => perform({ ...performance, takes: (performance.takes ?? 1_200) * (0.85 + seed * 0.075), seed }));
  const lesson = learn(examples(performance.path ? 'moving' : 'held', ...takes));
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
    expect(movementFrom(hidden, 'moving')).toBe('not-seen');
  });
});

describe('similar signs', () => {
  const tap: Path = (progress) => ({ x: 0.3 * Math.sin(progress * Math.PI) });
  const acrossThenDown: Path = (progress) => (progress < 0.5 ? { x: progress * 1.8 } : { x: 0.9, y: (progress - 0.5) * 1.8 });
  const alike = [
    ...signs,
    teach('tap', { photo: 'fist', path: tap, takes: 700 }),
    teach('across then down', { photo: 'fist', path: acrossThenDown, takes: 1_800 }),
  ];

  it('does not take a resting hand for a small movement', () => {
    expect(sentBy(alike, { photo: 'fist', takes: 4_000 })).toEqual([]);
    expect(sentBy(alike, { photo: 'fist', path: tap, takes: 700 })).toEqual(['tap']);
  });

  it('does not take half of a movement for all of it', () => {
    const downAndUp: Path = (progress) => ({ y: 0.5 * Math.sin(progress * Math.PI) });
    const nod = [teach('down and up', { photo: 'fist', path: downAndUp })];
    expect(sentBy(nod, { photo: 'fist', path: downAndUp })).toEqual(['down and up']);
    for (const far of [0.4, 0.6, 0.9]) {
      expect(sentBy(nod, { photo: 'fist', path: (progress) => ({ y: progress * far }), takes: 700 }), `down ${far}`).toEqual([]);
      expect(sentBy(nod, { photo: 'fist', path: (progress) => ({ y: (1 - progress) * far }), takes: 700 }), `up ${far}`).toEqual([]);
    }
  });

  it('waits for the end of a sign that begins like another', () => {
    expect(sentBy(alike, { photo: 'fist', path: across })).toEqual(['fist across']);
    expect(sentBy(alike, { photo: 'fist', path: acrossThenDown, takes: 1_800 })).toEqual(['across then down']);
  });

  it('tells a sign made with two hands from the same one made with one', () => {
    const both = [teach('one', { photo: 'victory' }), teach('two', { photo: 'victory', other: 'victory' })];
    expect(sentBy(both, { photo: 'victory' })).toEqual(['one']);
    expect(sentBy(both, { photo: 'victory', other: 'victory' })).toEqual(['two']);
  });

  it('keeps two hands apart when the model gives both the same side', () => {
    const sameSide = perform({ photo: 'openPalm', other: 'openPalm', path: down, seed: 5 })
      .map((reading, index) => (index % 2 ? reading : { ...reading, hands: reading.hands.map((hand) => ({ ...hand, side: 'right' as const })) }));
    const reader = new SignReader();
    const sent = sameSide.map((reading) => reader.update(reading, signs).sent).filter((seen) => seen !== null);
    expect(sent.map(({ sign }) => 'id' in sign && sign.id)).toEqual(['both down']);
  });
});

describe('built-in signs', () => {
  const yes = { sign: HAND_SIGNS[0], score: 0.9 };
  const builtIn = (taught: TaughtSign[], performance: Performance) => {
    const reader = new SignReader();
    return perform(performance)
      .map((reading) => reader.update({ ...reading, guess: yes }, taught).sent)
      .filter((seen) => seen !== null)
      .map(({ kind }) => kind);
  };

  it('are sent from a hand held still, and not from one that keeps waving', () => {
    const wave: Path = (progress) => ({ x: 0.35 * Math.sin(progress * 16 * Math.PI) });
    expect(builtIn([], { photo: 'openPalm' })).toEqual(['built-in']);
    for (const tick of [50, 100]) expect(builtIn([], { photo: 'openPalm', path: wave, takes: 4_000, tick }).length).toBeLessThanOrEqual(1);
  });

  it('are not sent in place of a movement made with the same handshape', () => {
    // Long enough afterwards for a slow computer to see that the hand has stopped.
    const thenRest: Path = (progress) => across(Math.min(1, progress * 2));
    for (const tick of [50, 100, 200, 400]) {
      expect(builtIn(signs, { photo: 'fist', path: thenRest, takes: 2_400, tick }), `${tick} ms`).toEqual(['taught']);
    }
  });

  it('are not sent for the handshape that a movement ends in', () => {
    const long: Path = (progress) => across(Math.min(1, progress * 3));
    expect(builtIn(signs, { photo: 'fist', path: long, takes: 3_600 })).toEqual(['taught']);
  });
});

describe('learning', () => {
  it('says what was wrong with an example', () => {
    const empty = perform({ photo: 'fist' }).map((reading) => ({ ...reading, hands: [] }));
    expect(movementFrom(empty, 'held')).toBe('not-seen');
    expect(movementFrom(perform({ photo: 'fist' }), 'moving')).toBe('did-not-move');
    expect(movementFrom(perform({ photo: 'fist', path: across, takes: 2_000 }), 'held')).toBe('moved');
  });

  it('finds the sign inside the waiting', () => {
    const [example] = examples('moving', perform({ photo: 'fist', path: across, takes: 800 })) as [Movement];
    expect(example.duration).toBeGreaterThan(600);
    expect(example.duration).toBeLessThan(1_000);
  });

  it('follows the hand that moves, not the one at rest', () => {
    const still = flip(handFrom('openPalm'));
    const takes = perform({ photo: 'fist', path: across }).map((reading, index) => ({ ...reading, hands: index % 5 < 2 ? [still] : [...reading.hands, ...(index % 5 === 4 ? [still] : [])] }));
    expect(movementFrom(takes, 'moving')).toMatchObject({ hands: 1, duration: expect.any(Number) });
  });

  it('asks for examples that are alike', () => {
    expect(learn(examples('moving', ...[across, back, down].map((path) => perform({ photo: 'fist', path })))))
      .toHaveProperty('problem', expect.stringContaining('too different'));
  });
});
