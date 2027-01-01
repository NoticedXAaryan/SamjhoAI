const WINDOW_MS = 60_000;
const MAX_KEYS = 10_000;

interface Limit {
  group: string;
  /** Requests per minute, per address. */
  max: number;
}

/**
 * A whole school or office can share one address, so these limits stop floods
 * rather than busy rooms. Password guessing is limited separately, by Better Auth.
 */
export function limitFor(pathname: string, method: string): Limit {
  const reading = method === 'GET';
  if (pathname.startsWith('/api/auth')) return reading ? { group: 'auth:read', max: 600 } : { group: 'auth:write', max: 60 };
  if (pathname === '/api/livekit/webhook') return { group: 'webhook', max: 6_000 };
  if (pathname.startsWith('/api/livekit')) return { group: 'token', max: 300 };
  // One every four seconds from each speaker.
  if (pathname.endsWith('/transcript') && !reading) return { group: 'transcript', max: 900 };
  if (pathname.startsWith('/api/meetings')) return reading ? { group: 'room:poll', max: 1_800 } : { group: 'room:write', max: 1_200 };
  return { group: 'page', max: 600 };
}

/**
 * The address our own proxy saw. Earlier entries in the header are supplied by
 * the client, who can write anything there.
 */
export function clientAddress(headers: Headers) {
  return headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
}

/** A fixed-window counter held in this process. Several app instances would each keep their own. */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetsAt: number }>();

  allow(address: string, { group, max }: Limit, now = Date.now()) {
    const key = `${group}:${address}`;
    const window = this.windows.get(key);
    if (window && window.resetsAt > now) {
      window.count += 1;
      return window.count <= max;
    }
    // Re-inserting keeps the map in age order, so the first key is always the oldest.
    this.windows.delete(key);
    if (this.windows.size >= MAX_KEYS) this.windows.delete(this.windows.keys().next().value!);
    this.windows.set(key, { count: 1, resetsAt: now + WINDOW_MS });
    return true;
  }
}
