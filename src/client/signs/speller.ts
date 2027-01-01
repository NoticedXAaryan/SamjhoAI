import { MAX_PHRASE_LENGTH } from '@/shared/gestures';

/** Long enough to be meant, short enough not to slow a practised speller much. */
const LETTER_MS = 300;
/** Recognition flickers between letters while the fingers are on their way. */
const DROPOUT_MS = 150;
/** Hands out of view this long end a word, and this much longer end the message. */
const SPACE_MS = 600;
const FINISH_MS = 1_800;
/** J and Z begin as another letter and then move. */
const BEGINS_AS: Record<string, string> = { J: 'I', Z: 'D' };
const MOVES_WITHIN_MS = 1_200;

const properCase = (text: string) => text.toLowerCase().replace(/(^|\s)\p{L}/gu, (start) => start.toUpperCase());

/** Builds words out of held letters. Lowering the hands ends the word, then sends it. */
export class Speller {
  private text = '';
  private readonly held = new Map<string, { since: number; lastSeen: number; added: boolean }>();
  private addedAt = -Infinity;
  private handsSeen = -Infinity;

  /** `finished` is a whole message, once. Until then `draft` is what has been spelled so far. */
  update(letter: string | null, handsInView: boolean, now: number): { draft: string; finished: string | null } {
    if (handsInView) this.handsSeen = now;
    this.follow(letter, now);

    const away = now - this.handsSeen;
    if (this.text && away > SPACE_MS && !this.text.endsWith(' ')) this.text += ' ';
    const finished = this.text && away > FINISH_MS ? properCase(this.text.trim()) : null;
    if (finished) this.clear();
    return { draft: properCase(this.text), finished };
  }

  undo() {
    this.text = this.text.trimEnd().slice(0, -1);
  }

  clear() {
    this.text = '';
  }

  private follow(letter: string | null, now: number) {
    for (const [other, { lastSeen }] of this.held) {
      // Seeing it again ends no hold, however long a slow computer took between pictures.
      if (other !== letter && now - lastSeen > DROPOUT_MS) this.held.delete(other);
    }
    if (!letter) return;
    const held = this.held.get(letter) ?? { since: now, lastSeen: now, added: false };
    held.lastSeen = now;
    this.held.set(letter, held);
    if (held.added || now - held.since < LETTER_MS || this.text.length >= MAX_PHRASE_LENGTH) return;
    if (this.text.endsWith(BEGINS_AS[letter] ?? '\0') && now - this.addedAt < MOVES_WITHIN_MS) this.undo();
    this.text += letter;
    held.added = true;
    this.addedAt = now;
  }
}
