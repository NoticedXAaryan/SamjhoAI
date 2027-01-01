import { describe, expect, it } from 'vitest';
import type { Reading } from './hands';
import { handFrom } from './photos.fixture';
import type { Guess } from './word-network';
import { WordWriter } from './word-writer';

const TICK_MS = 50;

/** Plays signs and pauses, in milliseconds, and answers each sign with the next of `answers`. */
function sign(answers: Guess[][], script: ({ hands: number } | { down: number })[], act?: (writer: WordWriter, time: number) => void) {
  const writer = new WordWriter(() => answers.shift() ?? []);
  const finished: string[] = [];
  let last = { draft: '', choices: [] as string[], unclear: false };
  let time = 0;
  for (const part of script) {
    const isUp = 'hands' in part;
    for (const end = time + (isUp ? part.hands : part.down); time < end; time += TICK_MS) {
      act?.(writer, time);
      const reading: Reading = { time, guess: null, hands: isUp ? [handFrom('openPalm')] : [] };
      const now = writer.update(reading);
      if (now.finished) finished.push(now.finished);
      last = now;
    }
  }
  return { ...last, finished };
}

const surely = (word: string): Guess[] => [{ word, chance: 0.9 }, { word: 'other', chance: 0.05 }];
const unsure: Guess[] = [{ word: 'mom', chance: 0.4 }, { word: 'grandma', chance: 0.3 }, { word: 'tree', chance: 0.02 }];

describe('WordWriter', () => {
  it('writes a word each time the hands go down, and sends when they stay down', () => {
    const answers = [surely('mom'), surely('happy')];
    expect(sign([...answers], [{ hands: 900 }, { down: 500 }, { hands: 900 }, { down: 500 }])).toMatchObject({ draft: 'Mom happy', finished: [] });
    expect(sign([...answers], [{ hands: 900 }, { down: 500 }, { hands: 900 }, { down: 3_000 }])).toMatchObject({ draft: '', finished: ['Mom happy'] });
  });

  it('does not end a word when fast hands blur for a moment', () => {
    expect(sign([surely('mom'), surely('happy')], [{ hands: 400 }, { down: 200 }, { hands: 400 }, { down: 500 }]).draft).toBe('Mom');
  });

  it('asks when it was not clear, and sends nothing that was not chosen', () => {
    expect(sign([unsure], [{ hands: 900 }, { down: 500 }])).toMatchObject({ draft: '', choices: ['mom', 'grandma'] });
    expect(sign([unsure], [{ hands: 900 }, { down: 8_000 }])).toMatchObject({ choices: [], finished: [] });
    const chosen = sign([unsure], [{ hands: 900 }, { down: 5_000 }], (writer, time) => {
      if (time === 2_000) writer.choose('grandma');
    });
    expect(chosen.finished).toEqual(['Grandma']);
  });

  it('says so when a sign could have been anything', () => {
    const anything: Guess[] = [{ word: 'mom', chance: 0.03 }, { word: 'tree', chance: 0.02 }];
    expect(sign([anything], [{ hands: 900 }, { down: 500 }])).toMatchObject({ choices: [], unclear: true });
    expect(sign([anything], [{ hands: 900 }, { down: 500 }, { hands: 300 }])).toMatchObject({ unclear: false });
  });

  it('can take a word back', () => {
    const undone = sign([surely('mom'), surely('happy')], [{ hands: 900 }, { down: 500 }, { hands: 900 }, { down: 1_000 }], (writer, time) => {
      if (time === 2_700) writer.undo();
    });
    expect(undone.draft).toBe('Mom');
  });

  it('ignores hands that are busy with something else', () => {
    expect(sign([surely('mom')], [{ hands: 7_000 }, { down: 500 }])).toMatchObject({ draft: '', choices: [] });
  });
});
