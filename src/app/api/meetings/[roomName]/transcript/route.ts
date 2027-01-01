import { NextRequest, NextResponse } from 'next/server';
import { transcriptMeetingId } from '@/server/admission';
import { getPerson } from '@/server/participant';
import { appendTranscript } from '@/server/transcripts';
import { RoomNameSchema, TranscriptBatchSchema } from '@/shared/validation';

export const dynamic = 'force-dynamic';

const MAX_CAPTION_AGE_MS = 15 * 60_000;

export async function POST(req: NextRequest, { params }: { params: Promise<{ roomName: string }> }) {
  try {
    const room = RoomNameSchema.safeParse((await params).roomName);
    const batch = TranscriptBatchSchema.safeParse(await req.json().catch(() => null));
    if (!room.success || !batch.success) {
      return NextResponse.json({ error: 'Invalid transcript.' }, { status: 400 });
    }

    const person = await getPerson(room.data);
    if (!person) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const meetingId = await transcriptMeetingId(room.data, person.id);
    if (!meetingId) return NextResponse.json({ error: 'You are not in this meeting.' }, { status: 403 });

    const now = Date.now();
    const saved = await appendTranscript(
      meetingId,
      person.id,
      batch.data.lines.map((line) => ({
        ...line,
        // The speaker comes from the credential and the clock is bounded, whatever the client sent.
        userId: person.id,
        userName: person.name,
        timestamp: Math.min(now, Math.max(now - MAX_CAPTION_AGE_MS, line.timestamp)),
      })),
    );
    if (!saved) return NextResponse.json({ error: 'You have too many lines in this transcript.' }, { status: 413 });
    return NextResponse.json({ saved: batch.data.lines.length });
  } catch (error) {
    console.error('Transcript could not be saved:', error);
    return NextResponse.json({ error: 'Transcript could not be saved.' }, { status: 500 });
  }
}
