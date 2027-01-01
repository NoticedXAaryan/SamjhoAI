import { describe, expect, it } from 'vitest';
import { groupTurns } from '@/components/TranscriptLines';
import { initials } from './initials';
import { parseRoomLink } from './room-link';
import { safeNextPath } from './safe-path';
import { addSpeaker, speakerColor } from './speaker-color';
import { transcriptToText } from './transcript-text';
import type { TranscriptLine } from './types';

const line = (userId: string, timestamp: number, overrides: Partial<TranscriptLine> = {}): TranscriptLine => ({
  userId, userName: userId, timestamp, type: 'speech', content: 'Hi', language: 'en-US', confidence: 1, ...overrides,
});

describe('parseRoomLink', () => {
  it('accepts a code or a pasted link', () => {
    for (const input of [
      'kd7m-x3qp-t9wz', ' KD7M-X3QP-T9WZ ', 'https://meet.example.com/meeting/kd7m-x3qp-t9wz?from=mail',
      'Join here: https://meet.example.com/meeting/kd7m-x3qp-t9wz',
    ]) expect(parseRoomLink(input)).toBe('kd7m-x3qp-t9wz');
  });

  it('rejects anything else', () => {
    for (const input of ['', 'not a code', 'https://example.com/', '../dashboard']) expect(parseRoomLink(input)).toBeNull();
  });
});

describe('safeNextPath', () => {
  it('keeps paths in this app', () => {
    expect(safeNextPath('/meeting/abc?x=1')).toBe('/meeting/abc?x=1');
  });

  it('never leads to another site', () => {
    for (const value of [undefined, ['/a'], 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '/.//evil.example', '/x/..//evil.example', '/%2e//evil.example']) {
      expect(safeNextPath(value)).toBe('/dashboard');
    }
  });
});

describe('initials', () => {
  it('takes the first and last name in any script', () => {
    expect(['Asha Rao', 'hari', 'Ana María de Souza', 'आशा राव', ' '].map(initials)).toEqual(['AR', 'H', 'AS', 'आरा', '']);
  });
});

describe('speakerColor', () => {
  it('gives the first six speakers six different colours, whoever they are', () => {
    const speakers = ['a', 'b', 'a', 'c', 'd', 'b', 'e', 'f'].reduce<string[]>(addSpeaker, []);
    expect(new Set(speakers.map((id) => speakerColor(speakers, id))).size).toBe(6);
  });

  it('keeps each colour when someone new speaks', () => {
    expect(speakerColor(['a', 'b'], 'b')).toBe(speakerColor(['a', 'b', 'c'], 'b'));
  });

  it('leaves people who have not spoken uncoloured', () => {
    expect(speakerColor(['a'], 'z')).toBe('inherit');
  });
});

describe('transcripts', () => {
  it('joins one speaker’s consecutive lines until they pause or someone else speaks', () => {
    const turns = groupTurns([line('a', 0), line('a', 5_000), line('b', 6_000), line('a', 7_000), line('a', 90_000)]);
    expect(turns.map((turn) => turn.length)).toEqual([2, 1, 1, 1]);
  });

  it('exports readable text and marks hand signs', () => {
    const text = transcriptToText([line('Asha', 0), line('Sana', 60_000, { type: 'gesture', content: 'Yes' })], 'en-GB', 'UTC');
    expect(text).toBe('[00:00] Asha: Hi\n[00:01] Sana: (hand sign) Yes');
  });
});
