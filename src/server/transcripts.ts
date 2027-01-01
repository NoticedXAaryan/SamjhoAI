import 'server-only';
import type { IdentifiedLine, TranscriptLine } from '@/shared/types';
import { db } from './db';

const MAX_LINES = 10_000;
/** Far more than anybody says in a day. Stops one person from filling the disk, or the host's transcript. */
const MAX_LINES_EACH = 5_000;

/** Saves what one person said. False when they have said too much. */
export async function appendTranscript(meetingId: string, userId: string, lines: IdentifiedLine[]) {
  // Everyone in the room sees caption ids, so an id alone would let others claim a line before it is saved.
  const own = `${userId}:`;
  const saved = await db.transcript.count({ where: { meetingId, segmentId: { startsWith: own } } });
  if (saved + lines.length > MAX_LINES_EACH) return false;
  await db.transcript.createMany({
    data: lines.map(({ id, ...line }) => ({ meetingId, segmentId: own + id, content: JSON.stringify(line) })),
    // A retry after a lost response must not duplicate lines.
    skipDuplicates: true,
  });
  return true;
}

export async function readTranscript(meetingId: string): Promise<TranscriptLine[]> {
  const rows = await db.transcript.findMany({
    where: { meetingId },
    orderBy: { createdAt: 'asc' },
    select: { content: true },
    take: MAX_LINES,
  });
  return rows
    .map((row) => JSON.parse(row.content) as TranscriptLine)
    // Speakers save in batches, so arrival order is not speaking order.
    .sort((a, b) => a.timestamp - b.timestamp);
}
