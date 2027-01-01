import type { Metadata } from 'next';
import Link from 'next/link';
import NotFound from '@/app/not-found';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { MeetingEntry } from '@/components/room/MeetingEntry';
import { buttonClass } from '@/components/ui/Button';
import { getSession } from '@/server/auth';
import { getPublicLiveKitUrl } from '@/server/env';
import { findMeeting } from '@/server/meetings';

export const metadata: Metadata = { title: 'Meeting', robots: { index: false } };

export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const [meeting, session] = await Promise.all([findMeeting((await params).id), getSession()]);
  // `notFound()` would send a blank page that only appears once scripts have run, and mistyped links are common.
  if (!meeting) return <NotFound />;

  if (meeting.status === 'ended') {
    return (
      <main className="grid min-h-dvh place-content-center px-6">
        <div className="max-w-lg space-y-5">
          <BrandLogo />
          <h1 className="text-3xl font-bold">This meeting has ended</h1>
          <p className="text-lg">{meeting.title} is over, and its link no longer works.</p>
          <div className="flex flex-wrap gap-3">
            {meeting.organizerId === session?.user.id && (
              <Link href={`/meeting/${meeting.roomName}/transcript`} className={buttonClass()}>Read the transcript</Link>
            )}
            <Link href={session ? '/dashboard' : '/'} className={buttonClass({ variant: 'secondary' })}>
              {session ? 'Back to your meetings' : 'Go to the home page'}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <MeetingEntry
      roomName={meeting.roomName}
      title={meeting.title}
      serverUrl={getPublicLiveKitUrl()}
      accountName={session?.user.name ?? null}
    />
  );
}
