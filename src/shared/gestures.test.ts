import { describe, expect, it } from 'vitest';
import { findSign, phraseFor, signFrom } from './gestures';
import { toSpeechLocale } from './languages';

const hand = (categoryName: string, score: number) => [{ categoryName, score }];

describe('signFrom', () => {
  it('recognises a confident handshape', () => {
    expect(signFrom([hand('Thumb_Up', 0.91)])).toMatchObject({ sign: { type: 'thumbs_up' }, score: 0.91 });
  });

  it('ignores unknown shapes, low confidence and empty pictures', () => {
    for (const hands of [[], [[]], [hand('None', 0.99)], [hand('Thumb_Up', 0.4)], [hand('Wave', 0.9)]]) {
      expect(signFrom(hands)).toBeNull();
    }
  });

  it('finds the sign when the other hand is only resting', () => {
    expect(signFrom([hand('None', 0.95), hand('Victory', 0.7)])?.sign.type).toBe('victory');
    expect(signFrom([hand('Open_Palm', 0.6), hand('Victory', 0.7)])?.sign.type).toBe('victory');
  });
});

describe('phraseFor', () => {
  const thumbUp = findSign('thumbs_up')!;

  it('says what the signer wrote, or the usual phrase', () => {
    expect(phraseFor(thumbUp, { thumbs_up: ' I agree ' })).toBe('I agree');
    expect(phraseFor(thumbUp, { thumbs_up: '  ' })).toBe('Yes');
    expect(phraseFor(thumbUp, {})).toBe('Yes');
  });
});

describe('toSpeechLocale', () => {
  it('uses a real speech-recognition locale and falls back to English', () => {
    expect(toSpeechLocale('hi')).toBe('hi-IN');
    expect(toSpeechLocale('xx')).toBe('en-US');
  });
});
