import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { EndMeetingButton } from '@/components/dashboard/EndMeetingButton';
import { JoinForm } from '@/components/dashboard/JoinForm';
import { NewMeeting } from '@/components/dashboard/NewMeeting';
import { SignOutButton } from '@/components/dashboard/SignOutButton';
import { LocalTime } from '@/components/LocalTime';
import { buttonClass } from '@/components/ui/Button';
import { CopyLinkButton } from '@/components/ui/CopyLinkButton';
import { getSession } from '@/server/auth';
import { listMeetings } from '@/server/meetings';

export const metadata = { title: 'Your meetings' };

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect('/sign-in');
  const { open, past } = await listMeetings(session.user.id);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-8">
      <header className="flex items-center justify-between gap-4 border-b py-4">
        <Link href="/" aria-label="Samjho home"><BrandLogo /></Link>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-muted">{session.user.name}</span>
          <SignOutButton />
        </div>
      </header>

      <main className="space-y-12 py-10">
        <h1 className="text-4xl font-bold">Your meetings</h1>
        <div className="grid gap-8 md:grid-cols-2">
          <NewMeeting />
          <JoinForm />
        </div>

        <MeetingList title="Open" empty="No open meetings. Start one above, or schedule one for later.">
          {open.map((meeting) => (
            <MeetingRow
              key={meeting.id}
              title={meeting.title}
              detail={<>{meeting.status === 'active' ? 'Started' : 'Starts'} <LocalTime value={meeting.startsAt.getTime()} format="dateTime" /></>}
            >
              <CopyLinkButton roomName={meeting.roomName} />
              <EndMeetingButton roomName={meeting.roomName} title={meeting.title} started={meeting.status === 'active'} />
              <Link href={`/meeting/${meeting.roomName}`} className={buttonClass({ size: 'sm' })}>
                Join<span className="sr-only"> {meeting.title}</span>
              </Link>
            </MeetingRow>
          ))}
        </MeetingList>

        <MeetingList title="Past" empty="Meetings you end appear here with their transcripts.">
          {past.map((meeting) => (
            <MeetingRow
              key={meeting.id}
              title={meeting.title}
              detail={<>Ended <LocalTime value={(meeting.endedAt ?? meeting.startsAt).getTime()} format="dateTime" /></>}
            >
              {meeting._count.transcripts > 0
                ? (
                  <Link href={`/meeting/${meeting.roomName}/transcript`} className={buttonClass({ size: 'sm', variant: 'secondary' })}>
                    Read transcript<span className="sr-only"> of {meeting.title}</span>
                  </Link>
                )
                : <span className="text-muted">No captions were used</span>}
            </MeetingRow>
          ))}
        </MeetingList>
      </main>
    </div>
  );
}

function MeetingList({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section>
      <h2 className="text-2xl font-bold">{title}</h2>
      {children.length === 0
        ? <p className="mt-3 text-muted">{empty}</p>
        : <ul className="mt-3 divide-y border-y">{children}</ul>}
    </section>
  );
}

function MeetingRow({ title, detail, children }: { title: string; detail: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold">{title}</p>
        <p className="text-muted">{detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}
