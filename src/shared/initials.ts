/** Up to two letters for somebody whose camera is off, in any script. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const ends = words.length > 1 ? [words[0], words.at(-1)!] : words;
  const segments = new Intl.Segmenter();
  return ends.map((word) => [...segments.segment(word)][0]?.segment ?? '').join('').toLocaleUpperCase();
}
