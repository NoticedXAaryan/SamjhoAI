import { describe, expect, it } from 'vitest';
import { defaultPreferences, parsePreferences } from './preferences';

describe('parsePreferences', () => {
  it('uses the defaults when nothing usable is stored', () => {
    for (const raw of [null, '', '{', 'null', '[]']) expect(parsePreferences(raw)).toEqual(defaultPreferences);
  });

  it('keeps valid choices', () => {
    const stored = {
      readCaptions: true, captionMySpeech: false, captionSize: 'xl', captionPosition: 'top',
      handSigns: true, highContrast: true, language: 'hi',
    };
    expect(parsePreferences(JSON.stringify(stored))).toEqual(stored);
  });

  it('replaces only the values it does not recognise', () => {
    expect(parsePreferences(JSON.stringify({ captionSize: 'huge', language: 'xx', readCaptions: true })))
      .toEqual({ ...defaultPreferences, readCaptions: true });
  });
});
