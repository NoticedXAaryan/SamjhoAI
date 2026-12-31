import type { TranscriptLine } from './types';

/** Plain text, one line per caption, in the reader's local time. */
export function transcriptToText(lines: TranscriptLine[], locale?: string, timeZone?: string) {
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone });
  return lines
    .map((line) => `[${time.format(line.timestamp)}] ${line.userName}: ${line.type === 'gesture' ? `(hand sign) ${line.content}` : line.content}`)
    .join('\n');
}
