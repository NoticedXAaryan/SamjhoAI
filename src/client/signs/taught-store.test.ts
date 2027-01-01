import { describe, expect, it } from 'vitest';
import { HAND } from './hands';
import { readSigns, writeSigns } from './taught-store';

const moment = (hands: number) => Array.from({ length: HAND * hands }, (_, index) => index / 8 - 4);
const signs = [
  { id: crypto.randomUUID(), phrase: 'नमस्ते', tolerance: 0.3, examples: [{ hands: 2 as const, duration: 0, moments: [moment(2)] }] },
  { id: crypto.randomUUID(), phrase: 'Thanks', tolerance: 0.25, examples: [{ hands: 1 as const, duration: 900, moments: Array(16).fill(moment(1)) }] },
];

describe('files of signs', () => {
  it('come back as they were written', () => {
    expect(readSigns(writeSigns(signs))).toEqual(signs);
  });

  it('are refused when they are anything else', () => {
    const file = JSON.parse(writeSigns(signs));
    const changed = (change: object) => JSON.stringify({ ...file, signs: [{ ...file.signs[0], ...change }] });
    const movement = file.signs[0].examples[0];
    for (const text of [
      null, '', '[]', '{}', changed({ phrase: '' }), changed({ id: 'x' }), changed({ examples: [] }),
      changed({ examples: [{ ...movement, moments: 'AAAA' }] }), changed({ examples: [{ ...movement, moments: '***' }] }),
      changed({ examples: [{ ...movement, hands: 1 }] }), changed({ examples: [{ ...movement, duration: 900 }] }),
    ]) expect(readSigns(text)).toBeNull();
  });
});
