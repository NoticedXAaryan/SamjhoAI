import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { decodeJar, upsertGuestSession } from './guest-session';

const secret = 'test-secret-that-is-longer-than-thirty-two-characters';
const now = Date.UTC(2026, 7, 27);
const join = (roomName: string, displayName: string, existingValue?: string) =>
  upsertGuestSession({ roomName, displayName, existingValue, now, secret });

describe('guest sessions', () => {
  it('round-trips a signed credential', () => {
    const { session, cookie } = join('room-a', 'Asha');
    expect(decodeJar(cookie.value, now, secret)).toEqual([session]);
    expect(cookie.options.httpOnly).toBe(true);
  });

  it('rejects missing, malformed, tampered and expired cookies', () => {
    const { session, cookie } = join('room-a', 'Asha');
    const [payload, signature] = cookie.value.split('.');
    const forged = Buffer.from(JSON.stringify({ sessions: [{ ...session, guestId: 'host' }] })).toString('base64url');
    for (const value of [undefined, '', 'x', `${payload}.`, `${forged}.${signature}`]) {
      expect(decodeJar(value, now, secret)).toEqual([]);
    }
    expect(decodeJar(cookie.value, now, 'another-secret-that-is-longer-than-thirty-two')).toEqual([]);
    expect(decodeJar(cookie.value, session.expiresAt, secret)).toEqual([]);
  });

  it('keeps separate credentials for each room', () => {
    const first = join('room-a', 'Asha');
    const second = join('room-b', 'Asha', first.cookie.value);
    expect(decodeJar(second.cookie.value, now, secret)).toEqual([second.session, first.session]);
    expect(second.session.guestId).not.toBe(first.session.guestId);
  });

  it('keeps a guest’s identity when they change their name', () => {
    const first = join('room-a', 'Asha');
    const renamed = join('room-a', 'Asha K', first.cookie.value);
    expect(renamed.session).toMatchObject({ guestId: first.session.guestId, displayName: 'Asha K' });
  });
});
