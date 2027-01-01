import { describe, expect, it } from 'vitest';
import { defaultPreferences, parsePreferences } from './preferences';

describe('parsePreferences', () => {
  it('uses the defaults when nothing usable is stored', () => {
    for (const raw of [null, '', '{', 'null', '[]']) expect(parsePreferences(raw)).toEqual(defaultPreferences);
  });

  it('keeps valid choices', () => {
    const stored = {
      readCaptions: true, captionMySpeech: false, captionSize: 'xl', captionPosition: 'top',
      handSigns: true, signMode: 'words', highContrast: true, language: 'hi',
      signPhrases: { thumbs_up: 'I agree' }, speakSigns: true,
    };
    expect(parsePreferences(JSON.stringify(stored))).toEqual(stored);
  });

  it('keeps only phrases for real signs, at a readable length', () => {
    const signPhrases = { thumbs_up: 'x'.repeat(200), victory: 5, wave: 'Hi' };
    expect(parsePreferences(JSON.stringify({ signPhrases })).signPhrases).toEqual({ thumbs_up: 'x'.repeat(80) });
  });

  it('replaces only the values it does not recognise', () => {
    expect(parsePreferences(JSON.stringify({ captionSize: 'huge', language: 'xx', signMode: 'mime', readCaptions: true })))
      .toEqual({ ...defaultPreferences, readCaptions: true });
  });
});
