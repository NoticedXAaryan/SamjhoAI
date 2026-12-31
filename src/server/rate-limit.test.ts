import { describe, expect, it } from 'vitest';
import { clientAddress, limitFor, RateLimiter } from './rate-limit';

describe('RateLimiter', () => {
  const limit = { group: 'page', max: 2 };

  it('counts per address and group, and starts again after a minute', () => {
    const limiter = new RateLimiter();
    expect([1, 2, 3].map(() => limiter.allow('a', limit, 0))).toEqual([true, true, false]);
    expect(limiter.allow('b', limit, 0)).toBe(true);
    expect(limiter.allow('a', { ...limit, group: 'token' }, 0)).toBe(true);
    expect(limiter.allow('a', limit, 60_000)).toBe(true);
  });
});

describe('clientAddress', () => {
  it('ignores addresses the client could have written itself', () => {
    expect(clientAddress(new Headers({ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientAddress(new Headers())).toBe('unknown');
  });
});

describe('limitFor', () => {
  it('leaves room for a class of 40 on one address', () => {
    // Everyone opens the link and joins within a minute; captions save every four seconds.
    expect(limitFor('/meeting/abc', 'GET').max).toBeGreaterThan(40 * 5);
    expect(limitFor('/api/livekit/token', 'POST').max).toBeGreaterThan(40);
    expect(limitFor('/api/meetings/abc/admission', 'GET').max).toBeGreaterThan(40 * 20);
    expect(limitFor('/api/meetings/abc/transcript', 'POST').max).toBeGreaterThan(40 * 15);
  });
});
