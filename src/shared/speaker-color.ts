const SPEAKER_COLORS = 6;

/**
 * Colours follow the order in which people first speak, so nobody shares one
 * until a seventh person does. Someone who has not spoken has no colour.
 */
export function speakerColor(speakers: readonly string[], userId: string) {
  const position = speakers.indexOf(userId);
  return position === -1 ? 'inherit' : `var(--speaker-${position % SPEAKER_COLORS})`;
}

export function addSpeaker(speakers: string[], userId: string) {
  return speakers.includes(userId) ? speakers : [...speakers, userId];
}
