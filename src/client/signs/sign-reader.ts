import type { HandSign } from '@/shared/gestures';
import { HoldDetector } from './hold-detector';
import { poseOf, type Reading } from './hands';
import { matchMoving, matchStill, MEMORY_MS, type TaughtSign } from './taught-signs';

export type Seen = { kind: 'built-in'; sign: HandSign } | { kind: 'taught'; sign: TaughtSign };

/** A moving sign is sent this long after it first fits, in case the next moment fits better. */
const SETTLE_MS = 150;
/** After a moving sign the hands come to rest, which is not another sign. */
const REST_MS = 1_200;
/** A hand that moved more than this, in palms, within `STEADY_MS` is not holding a sign. */
const STEADY_PALMS = 0.5;
const STEADY_MS = 250;

const keyOf = (seen: Seen) => (seen.kind === 'taught' ? seen.sign.id : seen.sign.type);

/** Decides, reading by reading, which sign is being held and which has just been made. */
export class SignReader {
  private readings: Reading[] = [];
  private readonly holds = new HoldDetector();
  private readonly known = new Map<string, Seen>();
  private forming: { sign: TaughtSign; strain: number; since: number } | null = null;
  private lastFit = -Infinity;
  /** Once sent, a movement must stop fitting before one can be sent again. */
  private ready = true;
  private lastMoving = -Infinity;

  update(reading: Reading, taught: readonly TaughtSign[]): { held: Seen | null; sent: Seen | null } {
    const { time } = reading;
    this.readings.push(reading);
    while (this.readings[0].time < time - MEMORY_MS) this.readings.shift();

    const moved = this.moving(time, taught);
    if (moved) return { held: null, sent: { kind: 'taught', sign: moved } };

    const resting = this.forming !== null || time - this.lastMoving < REST_MS;
    const seen = resting || !this.steady(time) ? null : this.still(reading, taught);
    if (seen) this.known.set(keyOf(seen), seen);
    const { held, send } = this.holds.update(seen && keyOf(seen), time);
    const shown = (held && this.known.get(held)) || null;
    return { held: shown, sent: send ? shown : null };
  }

  /** A sign somebody taught wins over a built-in one that looks the same. */
  private still(reading: Reading, taught: readonly TaughtSign[]): Seen | null {
    const match = matchStill(taught, reading);
    if (match) return { kind: 'taught', sign: match.sign };
    return reading.guess && { kind: 'built-in', sign: reading.guess.sign };
  }

  private moving(time: number, taught: readonly TaughtSign[]): TaughtSign | null {
    const match = matchMoving(taught, this.readings);
    if (match) this.lastFit = time;
    else if (time - this.lastFit > STEADY_MS) this.ready = true;
    if (match && this.ready && !(this.forming && this.forming.strain <= match.strain)) {
      this.forming = { ...match, since: this.forming?.since ?? time };
    }
    if (!this.forming || time - this.forming.since < SETTLE_MS) return null;
    const { sign } = this.forming;
    this.forming = null;
    this.ready = false;
    this.lastMoving = time;
    return sign;
  }

  private steady(time: number) {
    const recent = this.readings.filter((reading) => reading.time >= time - STEADY_MS && reading.hands.length > 0);
    if (recent.length < 2) return true;
    const last = recent[recent.length - 1];
    return last.hands.every((hand) => {
      const before = recent[0].hands.find(({ side }) => side === hand.side);
      if (!before) return true;
      const [a, b] = [poseOf(before), poseOf(hand)];
      return Math.hypot(a.x - b.x, a.y - b.y) / b.palm < STEADY_PALMS;
    });
  }
}
