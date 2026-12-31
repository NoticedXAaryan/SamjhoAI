import { randomInt } from 'node:crypto';

// No vowels, so no accidental words; no 0/1/l, so codes survive being read aloud or copied by hand.
const ALPHABET = 'bcdfghjkmnpqrstvwxz23456789';

/** A code like `kd7m-x3qp-t9wz`: 57 bits, short enough to fingerspell. */
export function createRoomCode() {
  const letters = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${letters.slice(0, 4)}-${letters.slice(4, 8)}-${letters.slice(8)}`;
}
