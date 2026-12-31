const FRAMES_TO_CONFIRM = 6;
const REPEAT_AFTER_MS = 4_000;

/**
 * Turns noisy per-frame guesses into deliberate signs: a sign counts once it has
 * been held for several frames, and again only after it is held for a while.
 */
export class HoldDetector {
  private current: string | null = null;
  private frames = 0;
  private lastSent: { sign: string; at: number } | null = null;

  /** `held` is the confirmed sign, if any; `send` is true when it should be shared now. */
  update(sign: string | null, now: number): { held: string | null; send: boolean } {
    this.frames = sign !== null && sign === this.current ? this.frames + 1 : 1;
    this.current = sign;
    if (sign === null || this.frames < FRAMES_TO_CONFIRM) return { held: null, send: false };
    const repeat = this.lastSent?.sign === sign && now - this.lastSent.at < REPEAT_AFTER_MS;
    if (!repeat) this.lastSent = { sign, at: now };
    return { held: sign, send: !repeat };
  }
}
