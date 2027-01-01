import type { HandSign } from '@/shared/gestures';
import { HoldDetector } from './hold-detector';
import { poseOf, type Hand, type Pose, type Reading } from './hands';
import { fitsBetter, matchMoving, matchStill, MEMORY_MS, type Match, type TaughtSign } from './taught-signs';

export type Seen = { kind: 'built-in'; sign: HandSign } | { kind: 'taught'; sign: TaughtSign };

/** A moving sign is sent once the hands stop, in case what fits now is only the start of a longer one. */
const SETTLE_MS = 150;
const LONGEST_SETTLE_MS = 1_500;
const STOPPED_PALMS = 0.15;
const STOPPED_MS = 120;
/** A hand further than this from where it began to hold a sign is not holding it, however slowly it got there. */
const STEADY_PALMS = 0.5;
/** A movement must stop fitting for this long before it can be sent again. */
const APART_MS = 250;
/** After a moving sign the hands come to rest, which is not another sign. */
const REST_MS = 1_200;
/** The handshape a movement ended in belongs to it, so holding it on sends nothing. */
const ENDING_MS = 400;
/** What was seen longer ago than this says nothing about how the hand is moving now. */
const STALE_MS = 1_000;

const keyOf = (seen: Seen) => (seen.kind === 'taught' ? seen.sign.id : seen.sign.type);

/** Decides, reading by reading, which sign is being held and which has just been made. */
export class SignReader {
  private readings: Reading[] = [];
  private readonly holds = new HoldDetector();
  private readonly known = new Map<string, Seen>();
  private forming: (Match & { since: number }) | null = null;
  private lastFit = -Infinity;
  /** Once sent, a movement must stop fitting before one can be sent again. */
  private ready = true;
  private lastMoving = -Infinity;
  /** Where each hand was when it came to rest. */
  private readonly rests = new Map<Hand['side'], Pose>();

  /** `done` is true while a sign that has been sent is still being held. */
  update(reading: Reading, taught: readonly TaughtSign[]): { held: Seen | null; done: boolean; sent: Seen | null } {
    const { time } = reading;
    this.readings.push(reading);
    while (this.readings[0].time < time - MEMORY_MS) this.readings.shift();

    const moved = this.moving(time, taught);
    if (moved) return { held: null, done: false, sent: { kind: 'taught', sign: moved } };

    const seen = this.forming ? null : this.still(reading, taught);
    if (seen) this.known.set(keyOf(seen), seen);
    const { held, send, done } = this.holds.update(seen && keyOf(seen), time, this.hasLeftRest(reading));
    const sinceMoving = time - this.lastMoving;
    if (sinceMoving < ENDING_MS) this.holds.spend();
    if (this.forming || sinceMoving < REST_MS) return { held: null, done: false, sent: null };
    const shown = (held && this.known.get(held)) || null;
    return { held: shown, done, sent: send ? shown : null };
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
    else if (time - this.lastFit > APART_MS) this.ready = true;
    if (match && this.ready && fitsBetter(match, this.forming)) this.forming = { ...match, since: this.forming?.since ?? time };
    if (!this.forming) return null;
    const waited = time - this.forming.since;
    if (waited < SETTLE_MS || (waited < LONGEST_SETTLE_MS && this.isStillMoving())) return null;
    const { sign } = this.forming;
    this.forming = null;
    this.ready = false;
    this.lastMoving = time;
    return sign;
  }

  private isStillMoving() {
    const last = this.readings[this.readings.length - 1];
    const before = this.readings.findLast(({ time, hands }) => hands.length > 0 && time <= last.time - STOPPED_MS);
    if (!before || last.time - before.time > STALE_MS) return false;
    return last.hands.some((hand) => {
      const earlier = before.hands.find(({ side }) => side === hand.side);
      return earlier !== undefined && apart(poseOf(earlier), poseOf(hand)) > STOPPED_PALMS;
    });
  }

  /** Also takes note of where the hands are now, if they have. */
  private hasLeftRest({ hands }: Reading) {
    const poses = hands.map((hand) => [hand.side, poseOf(hand)] as const);
    const left = poses.some(([side, pose]) => {
      const rest = this.rests.get(side);
      return !rest || apart(rest, pose) > STEADY_PALMS;
    });
    if (left) for (const [side, pose] of poses) this.rests.set(side, pose);
    return left;
  }
}

/** In palms. */
const apart = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, a.y - b.y) / b.palm;
