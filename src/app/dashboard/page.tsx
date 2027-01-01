import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppHeader } from '@/components/dashboard/AppHeader';
import { DeleteMeetingButton } from '@/components/dashboard/DeleteMeetingButton';
import { EndMeetingButton } from '@/components/dashboard/EndMeetingButton';
import { JoinForm } from '@/components/dashboard/JoinForm';
import { NewMeeting } from '@/components/dashboard/NewMeeting';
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
      <AppHeader userName={session.user.name} />

      <main className="space-y-12 py-10">
        <h1 className="text-4xl font-bold">Your meetings</h1>
        <div className="grid items-start gap-8 md:grid-cols-2">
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
              <DeleteMeetingButton roomName={meeting.roomName} title={meeting.title} />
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
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 sm:flex-nowrap">
      <div className="min-w-0">
        <p className="line-clamp-2 text-lg break-words font-semibold">{title}</p>
        <p className="text-muted">{detail}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}
