/** How long a sign is held before it is sent. Long enough that talking with your hands sends nothing. */
export const HOLD_MS = 800;
/** Recognition drops out for a moment now and then; the hand has not really moved. */
const DROPOUT_MS = 300;

/**
 * Turns noisy guesses into deliberate signs. Measured in time, not frames, so a
 * sign takes equally long on a fast computer and a slow one.
 */
export class HoldDetector {
  private sign: string | null = null;
  private since = 0;
  private lastSeen = 0;
  private sent = false;

  /** `held` is the sign being made, if any. `send` is true once per hold: lower the hand to send it again. */
  update(seen: string | null, now: number): { held: string | null; send: boolean } {
    if (seen !== this.sign) {
      const dropout = this.sign !== null && now - this.lastSeen < DROPOUT_MS;
      if (dropout) return { held: this.sign, send: false };
      this.sign = seen;
      this.since = now;
      this.sent = false;
    }
    this.lastSeen = now;
    const send = this.sign !== null && !this.sent && now - this.since >= HOLD_MS;
    if (send) this.sent = true;
    return { held: this.sign, send };
  }
}
