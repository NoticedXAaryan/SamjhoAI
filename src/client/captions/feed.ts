import type { CaptionPacket } from '@/shared/types';

const MAX_LINES = 500;
/** How long a finished line stays in the caption band. */
const LINE_VISIBLE_MS = 8_000;
/** A phrase that stops updating without finishing was lost in transit. */
const UNFINISHED_VISIBLE_MS = 6_000;
const MAX_VISIBLE_LINES = 3;

export type FeedLine = CaptionPacket & { receivedAt: number };

const sameLine = (a: CaptionPacket, b: CaptionPacket) => a.id === b.id && a.userId === b.userId;

/** Adds a caption, or updates it in place while the speaker is still talking. */
export function addToFeed(lines: FeedLine[], caption: CaptionPacket, now: number): FeedLine[] {
  const line = { ...caption, receivedAt: now };
  const index = lines.findIndex((existing) => sameLine(existing, caption));
  if (index === -1) return [...lines, line].slice(-MAX_LINES);
  // Unreliable packets can arrive after the finished line they belong to.
  if (lines[index].final && !caption.final) return lines;
  return lines.with(index, line);
}

/** Signs for people who are not reading captions, and so have no band to see them in. */
export function visibleSigns(lines: FeedLine[], now: number, ownId: string) {
  return visibleLines(lines.filter((line) => line.type === 'gesture' && line.userId !== ownId), now);
}

/** The lines to show in the caption band, oldest first, as subtitles read. */
export function visibleLines(lines: FeedLine[], now: number) {
  return lines
    .filter((line) => now - line.receivedAt < (line.final ? LINE_VISIBLE_MS : UNFINISHED_VISIBLE_MS))
    .slice(-MAX_VISIBLE_LINES);
}
