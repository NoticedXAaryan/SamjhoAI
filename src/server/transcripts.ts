import 'server-only';
import type { IdentifiedLine, TranscriptLine } from '@/shared/types';
import { db } from './db';

const MAX_LINES = 10_000;

export async function appendTranscript(meetingId: string, lines: IdentifiedLine[]) {
  await db.transcript.createMany({
    data: lines.map(({ id, ...line }) => ({ meetingId, segmentId: id, content: JSON.stringify(line) })),
    // A retry after a lost response must not duplicate lines.
    skipDuplicates: true,
  });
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
