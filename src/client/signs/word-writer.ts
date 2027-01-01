import { MAX_PHRASE_LENGTH } from '@/shared/gestures';
import type { Reading } from './hands';
import type { Guess } from './word-network';

/** Hands out of view this long end a sign. Blur hides them for less. */
const LOWERED_MS = 350;
/** And this much longer end the message. */
const FINISH_MS = 2_000;
/** Time to choose between words when it was not clear which was signed. */
const CHOOSE_MS = 6_000;
/** Nobody takes longer over one word. Hands in view for this long are doing something else. */
const LONGEST_MS = 5_000;
/** Written down without asking. `models/asl-words/README.md` shows what each choice costs. */
export const SURE = 0.5;
/** Offered as a choice. Below this it could be anything. */
const POSSIBLE = 0.1;

const sentence = (words: readonly string[]) => {
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Builds a message out of signed words. Lowering the hands ends a word, and leaving them down sends the message. */
export class WordWriter {
  private words: string[] = [];
  private choices: string[] = [];
  private unclear = false;
  private readings: Reading[] = [];
  private handsSeen = -Infinity;

  constructor(private readonly read: (readings: readonly Reading[]) => Guess[]) {}

  /**
   * `finished` is a whole message, once. Until then `draft` is what has been signed
   * so far. `unclear` is true after a sign that could have been anything.
   */
  update(reading: Reading): { draft: string; choices: string[]; unclear: boolean; finished: string | null } {
    const { time, hands } = reading;
    const away = time - this.handsSeen;
    if (hands.length > 0) {
      this.handsSeen = time;
      this.choices = [];
      this.unclear = false;
      this.readings.push(reading);
    } else if (this.readings.length > 0) {
      this.readings.push(reading);
      if (away > LOWERED_MS) this.endWord();
    }

    let finished: string | null = null;
    if (this.readings.length === 0 && away > (this.choices.length > 0 ? CHOOSE_MS : FINISH_MS)) {
      finished = this.words.length > 0 ? sentence(this.words) : null;
      this.clear();
    }
    return { draft: sentence(this.words), choices: this.choices, unclear: this.unclear, finished };
  }

  choose(word: string) {
    this.add(word);
    this.choices = [];
  }

  undo() {
    this.words.pop();
  }

  clear() {
    this.words = [];
    this.choices = [];
    this.unclear = false;
    this.readings = [];
  }

  private add(word: string) {
    if (sentence([...this.words, word]).length <= MAX_PHRASE_LENGTH) this.words.push(word);
  }

  private endWord() {
    const { readings } = this;
    this.readings = [];
    if (this.handsSeen - readings[0].time > LONGEST_MS) return;
    const guesses = this.read(readings);
    if (guesses[0]?.chance >= SURE) {
      this.add(guesses[0].word);
      return;
    }
    this.choices = guesses.filter(({ chance }) => chance >= POSSIBLE).map(({ word }) => word);
    this.unclear = this.choices.length === 0;
  }
}
