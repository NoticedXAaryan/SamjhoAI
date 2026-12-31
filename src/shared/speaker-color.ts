const SPEAKER_COLORS = 6;

/** A stable colour per person, so a speaker looks the same live and in the transcript. */
export function speakerColor(userId: string) {
  let hash = 0;
  for (const character of userId) hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  return `var(--speaker-${hash % SPEAKER_COLORS})`;
}
