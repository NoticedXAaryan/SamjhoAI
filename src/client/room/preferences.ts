import { HAND_SIGNS, MAX_PHRASE_LENGTH, type SignPhrases } from '@/shared/gestures';
import { isSpeechLanguage } from '@/shared/languages';

/** What hands are read as: built-in and taught signs, words of ASL, or letters of its alphabet. */
export type SignMode = 'signs' | 'words' | 'letters';

export interface RoomPreferences {
  /** Show captions, and ask everyone else in the room to be captioned. */
  readCaptions: boolean;
  /** Allow this person's speech to be captioned when somebody needs it. */
  captionMySpeech: boolean;
  captionSize: 'md' | 'lg' | 'xl';
  captionPosition: 'top' | 'bottom';
  handSigns: boolean;
  signMode: SignMode;
  /** What this person's signs say, where they have changed it. */
  signPhrases: SignPhrases;
  /** Read other people's signs aloud. */
  speakSigns: boolean;
  highContrast: boolean;
  language: string;
}

const STORAGE_KEY = 'samjho.room.v2';

export const defaultPreferences: RoomPreferences = {
  readCaptions: false,
  captionMySpeech: true,
  captionSize: 'md',
  captionPosition: 'bottom',
  handSigns: false,
  signMode: 'signs',
  signPhrases: {},
  speakSigns: false,
  highContrast: false,
  language: 'en',
};

function parsePhrases(stored: unknown): SignPhrases {
  const phrases: SignPhrases = {};
  for (const { type } of HAND_SIGNS) {
    const phrase = (stored as Record<string, unknown> | null | undefined)?.[type];
    if (typeof phrase === 'string' && phrase) phrases[type] = phrase.slice(0, MAX_PHRASE_LENGTH);
  }
  return phrases;
}

/** Reads stored preferences, falling back per field so one bad value costs only itself. */
export function parsePreferences(raw: string | null): RoomPreferences {
  let stored: Partial<RoomPreferences> = {};
  try {
    stored = (JSON.parse(raw ?? '{}') as Partial<RoomPreferences> | null) ?? {};
  } catch {
    // Corrupt storage: use the defaults.
  }
  return {
    readCaptions: stored.readCaptions === true,
    captionMySpeech: stored.captionMySpeech !== false,
    captionSize: stored.captionSize === 'lg' || stored.captionSize === 'xl' ? stored.captionSize : 'md',
    captionPosition: stored.captionPosition === 'top' ? 'top' : 'bottom',
    handSigns: stored.handSigns === true,
    signMode: stored.signMode === 'words' || stored.signMode === 'letters' ? stored.signMode : 'signs',
    signPhrases: parsePhrases(stored.signPhrases),
    speakSigns: stored.speakSigns === true,
    highContrast: stored.highContrast === true,
    language: typeof stored.language === 'string' && isSpeechLanguage(stored.language) ? stored.language : 'en',
  };
}

export function loadPreferences() {
  return parsePreferences(window.localStorage.getItem(STORAGE_KEY));
}

export function savePreferences(preferences: RoomPreferences) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
