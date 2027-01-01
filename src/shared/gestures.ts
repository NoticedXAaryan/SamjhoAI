/** Every handshape the recognition model knows, with what it says unless the signer changes it. */
export const HAND_SIGNS = [
  { type: 'open_palm', category: 'Open_Palm', picture: '✋', name: 'Open hand', phrase: 'Hello' },
  { type: 'closed_fist', category: 'Closed_Fist', picture: '✊', name: 'Closed fist', phrase: 'Please wait' },
  { type: 'point', category: 'Pointing_Up', picture: '☝️', name: 'Finger up', phrase: 'I have a question' },
  { type: 'thumbs_up', category: 'Thumb_Up', picture: '👍', name: 'Thumb up', phrase: 'Yes' },
  { type: 'thumbs_down', category: 'Thumb_Down', picture: '👎', name: 'Thumb down', phrase: 'No' },
  { type: 'victory', category: 'Victory', picture: '✌️', name: 'Two fingers', phrase: 'Thank you' },
  { type: 'i_love_you', category: 'ILoveYou', picture: '🤟', name: 'I love you', phrase: 'I love you' },
] as const;

export type HandSign = (typeof HAND_SIGNS)[number];
export type HandSignType = HandSign['type'];
/** Phrases a signer has written for themselves. */
export type SignPhrases = Partial<Record<HandSignType, string>>;

export const MAX_PHRASE_LENGTH = 80;
const MIN_SCORE = 0.55;

export const findSign = (type: string | undefined) => HAND_SIGNS.find((sign) => sign.type === type);
export const phraseFor = (sign: HandSign, phrases: SignPhrases) => phrases[sign.type]?.trim() || sign.phrase;

interface Guess {
  categoryName: string;
  score: number;
}

/** The surest sign among the hands in view. Another hand resting in the picture does not hide it. */
export function signFrom(hands: readonly (readonly Guess[])[]): { sign: HandSign; score: number } | null {
  let best: { sign: HandSign; score: number } | null = null;
  for (const [guess] of hands) {
    const sign = HAND_SIGNS.find(({ category }) => category === guess?.categoryName);
    if (sign && guess.score >= MIN_SCORE && guess.score > (best?.score ?? 0)) best = { sign, score: Math.min(1, guess.score) };
  }
  return best;
}
