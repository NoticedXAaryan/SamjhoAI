import { describe, expect, it } from 'vitest';
import {
  decideEntry,
  DENIED_COOLDOWN_MS,
  mayWriteTranscript,
  TRANSCRIPT_GRACE_MS,
  type AdmissionStatus,
  type EntryMeeting,
} from './entry-policy';

const now = Date.UTC(2026, 11, 31);
const meeting = (overrides: Partial<EntryMeeting> = {}): EntryMeeting => ({
  organizerId: 'host', status: 'active', endedAt: null, waitingRoom: false, locked: false, ...overrides,
});
const record = (status: AdmissionStatus, displayName = 'Asha', ageMs = 0) => ({
  status, displayName, updatedAt: new Date(now - ageMs),
});
const guest = { id: 'guest_1', name: 'Asha', isGuest: true };
const host = { id: 'host', name: 'Hari', isGuest: false };

describe('decideEntry', () => {
  it('always lets the host in while the meeting is open', () => {
    expect(decideEntry(meeting({ locked: true, waitingRoom: true }), null, host, now)).toBe('host');
    expect(decideEntry(meeting({ status: 'ended' }), null, host, now)).toBe('ended');
  });

  it('never treats a guest as the host, whatever their id', () => {
    expect(decideEntry(meeting({ locked: true }), null, { ...host, isGuest: true }, now)).toBe('locked');
  });

  it('follows the waiting room and lock for newcomers', () => {
    expect(decideEntry(meeting(), null, guest, now)).toBe('admit');
    expect(decideEntry(meeting({ waitingRoom: true }), null, guest, now)).toBe('wait');
    expect(decideEntry(meeting({ waitingRoom: true, locked: true }), null, guest, now)).toBe('locked');
  });

  it('lets an admitted person reconnect, even to a locked meeting', () => {
    expect(decideEntry(meeting({ waitingRoom: true, locked: true }), record('admitted'), guest, now)).toBe('admit');
  });

  it('sends an admitted guest back to the waiting room when they change their name', () => {
    expect(decideEntry(meeting({ waitingRoom: true }), record('admitted', 'Someone else'), guest, now)).toBe('wait');
    expect(decideEntry(meeting(), record('admitted', 'Someone else'), guest, now)).toBe('admit');
  });

  it('keeps a removed person out for good', () => {
    expect(decideEntry(meeting(), record('removed', 'Asha', 1e9), guest, now)).toBe('removed');
  });

  it('lets a denied person knock again only after the cooldown', () => {
    const open = meeting({ waitingRoom: true });
    expect(decideEntry(open, record('denied', 'Asha', DENIED_COOLDOWN_MS - 1), guest, now)).toBe('denied');
    expect(decideEntry(open, record('denied', 'Asha', DENIED_COOLDOWN_MS), guest, now)).toBe('wait');
  });
});

describe('mayWriteTranscript', () => {
  it('accepts only the host and admitted people', () => {
    expect(mayWriteTranscript(meeting(), null, 'host', now)).toBe(true);
    expect(mayWriteTranscript(meeting(), record('admitted'), 'guest_1', now)).toBe(true);
    expect(mayWriteTranscript(meeting(), null, 'guest_1', now)).toBe(false);
    for (const status of ['pending', 'denied', 'removed'] as const) {
      expect(mayWriteTranscript(meeting(), record(status), 'guest_1', now)).toBe(false);
    }
  });

  it('accepts lines still in flight when the meeting ends, then closes', () => {
    const ended = (ageMs: number) => meeting({ status: 'ended', endedAt: new Date(now - ageMs) });
    expect(mayWriteTranscript(ended(TRANSCRIPT_GRACE_MS), null, 'host', now)).toBe(true);
    expect(mayWriteTranscript(ended(TRANSCRIPT_GRACE_MS + 1), null, 'host', now)).toBe(false);
  });
});
