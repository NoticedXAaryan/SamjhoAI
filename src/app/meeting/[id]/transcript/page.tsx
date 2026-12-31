import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DownloadTranscript } from '@/components/DownloadTranscript';
import { LocalTime } from '@/components/LocalTime';
import { RefreshSoon } from '@/components/RefreshSoon';
import { TranscriptLines } from '@/components/TranscriptLines';
import { getSession } from '@/server/auth';
import { findMeeting } from '@/server/meetings';
import { readTranscript } from '@/server/transcripts';

export const metadata = { title: 'Transcript' };

export default async function TranscriptPage({ params }: { params: Promise<{ id: string }> }) {
  const [meeting, session] = await Promise.all([findMeeting((await params).id), getSession()]);
  // Only the host may read it. To anyone else the page does not exist.
  if (!meeting || meeting.organizerId !== session?.user.id) notFound();
  const lines = await readTranscript(meeting.id);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-8">
      <Link href="/dashboard" className="font-semibold text-accent underline">Your meetings</Link>
      <h1 className="mt-4 text-4xl font-bold">{meeting.title}</h1>
      <p className="mt-2 text-muted"><LocalTime value={meeting.startsAt.getTime()} format="dateTime" /></p>
      {/* When a meeting ends, everyone's last words are still on their way here. */}
      <RefreshSoon />
      {lines.length === 0 ? (
        <p className="mt-8 text-lg">
          Nothing was captioned in this meeting. A transcript is made only while somebody has captions turned on.
        </p>
      ) : (
        <>
          <div className="mt-6"><DownloadTranscript title={meeting.title} lines={lines} /></div>
          <div className="mt-8 text-lg"><TranscriptLines lines={lines} /></div>
        </>
      )}
    </main>
  );
}
