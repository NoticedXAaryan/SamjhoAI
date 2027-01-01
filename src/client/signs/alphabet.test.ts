import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Alphabet } from './alphabet';
import type { Hand } from './hands';
import { handFrom, type Photo } from './photos.fixture';
import { Speller } from './speller';

describe('the ASL alphabet', () => {
  let alphabet: Alphabet;
  beforeAll(async () => {
    alphabet = await Alphabet.asl();
  });
  const read = (...hands: Hand[]) => alphabet.read({ time: 0, guess: null, hands })?.letter ?? null;
  const flip = (hand: Hand): Hand => ({ side: 'left', points: hand.points.map((point) => ({ ...point, x: 1 - point.x })) });

  it('reads photos of people it was not trained on, with either hand', () => {
    for (const [photo, letter] of [['victory', 'V'], ['otherVictory', 'V'], ['fist', 'S']] as [Photo, string][]) {
      expect(read(handFrom(photo)), photo).toBe(letter);
      expect(read(flip(handFrom(photo))), `${photo}, left`).toBe(letter);
      expect(read(handFrom(photo, { x: 0.3, size: 0.4 })), `${photo}, far away`).toBe(letter);
    }
    // This photo is of a left hand.
    expect(read({ ...handFrom('pointing'), side: 'left' })).toBe('D');
  });

  it('does not read a letter into hands that are not making one', () => {
    expect(read()).toBeNull();
    expect(read(handFrom('thumbUp'))).toBeNull();
    expect(read(handFrom('openPalm'))).toBeNull();
  });

  it('knows the samples it was trained on', () => {
    const { scale, letters, data } = JSON.parse(readFileSync('models/asl-alphabet/samples.json', 'utf8')) as
      { scale: number; letters: [string, number][]; data: string };
    const bytes = new Int8Array(Uint8Array.from(Buffer.from(data, 'base64')).buffer);
    let at = 0;
    let right = 0;
    let wrong = 0;
    for (const [letter, count] of letters) {
      for (let index = 0; index < count; index++, at += 63) {
        const values = bytes.subarray(at, at + 63);
        const points = Array.from({ length: 21 }, (_, joint) => ({
          x: values[joint * 3] / scale, y: values[joint * 3 + 1] / scale, z: values[joint * 3 + 2] / scale,
        }));
        const seen = read({ side: 'right', points });
        if (seen === letter) right++;
        else if (seen) wrong++;
      }
    }
    const total = at / 63;
    expect(right / total).toBeGreaterThan(0.9);
    expect(wrong / total).toBeLessThan(0.01);
  });
});

describe('Speller', () => {
  /** Plays letters, each held for a while. `-` is a hand between letters and `_` is no hand. */
  function spell(script: string, held = 400, tick = 50) {
    const speller = new Speller();
    const finished: string[] = [];
    let now = 0;
    let draft = '';
    for (const mark of script) {
      for (const end = now + held; now < end; now += tick) {
        const result = speller.update(/[A-Z]/.test(mark) ? mark : null, mark !== '_', now);
        draft = result.draft;
        if (result.finished) finished.push(result.finished);
      }
    }
    return { draft, finished };
  }

  it('sends what was spelled once the hands are lowered', () => {
    expect(spell('ASHA')).toEqual({ draft: 'Asha', finished: [] });
    expect(spell('ASHA_____')).toEqual({ draft: '', finished: ['Asha'] });
    expect(spell('HI__ASHA_____').finished).toEqual(['Hi Asha']);
  });

  it('doubles a letter only when the hand changes in between', () => {
    expect(spell('ANNA').draft).toBe('Ana');
    expect(spell('AN-NA').draft).toBe('Anna');
  });

  it('reads letters on a slow computer', () => {
    expect(spell('AN-NA_____', 900, 300).finished).toEqual(['Anna']);
  });

  it('ignores shapes the hand only passes through', () => {
    expect(spell('ASHA', 200).draft).toBe('');
  });

  it('lets J and Z begin as I and D', () => {
    expect(spell('IJO').draft).toBe('Jo');
    expect(spell('LIZ').draft).toBe('Liz');
    expect(spell('DZ').draft).toBe('Z');
  });
});
