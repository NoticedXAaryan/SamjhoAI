import 'server-only';
import { db } from './db';
import { createRoomCode } from './room-code';

const summary = { id: true, roomName: true, title: true, status: true, startsAt: true, endedAt: true } as const;

export async function createMeeting(input: {
  organizerId: string;
  title?: string;
  startsAt?: Date;
  waitingRoom: boolean;
}) {
  return db.meeting.create({
    data: {
      roomName: createRoomCode(),
      title: input.title ?? 'Untitled meeting',
      startsAt: input.startsAt ?? new Date(),
      waitingRoom: input.waitingRoom,
      organizerId: input.organizerId,
    },
    select: { roomName: true },
  });
}

export async function listMeetings(organizerId: string) {
  const [open, past] = await Promise.all([
    db.meeting.findMany({
      where: { organizerId, status: { not: 'ended' } },
      orderBy: { startsAt: 'asc' },
      take: 50,
      select: summary,
    }),
    db.meeting.findMany({
      where: { organizerId, status: 'ended' },
      orderBy: { endedAt: 'desc' },
      take: 50,
      select: { ...summary, _count: { select: { transcripts: true } } },
    }),
  ]);
  return { open, past };
}

export async function findMeeting(roomName: string) {
  return db.meeting.findUnique({ where: { roomName }, select: { ...summary, organizerId: true } });
}

/** Safe to repeat: ending a meeting that has already ended changes nothing. */
export async function markMeetingEnded(roomName: string, organizerId: string) {
  await db.meeting.updateMany({
    where: { roomName, organizerId, status: { not: 'ended' } },
    data: { status: 'ended', endedAt: new Date() },
  });
}

/** Removes the meeting with its transcript and the names of everyone who came. */
export async function deleteEndedMeeting(roomName: string, organizerId: string) {
  await db.meeting.deleteMany({ where: { roomName, organizerId, status: 'ended' } });
}

export async function listActiveRooms(organizerId: string) {
  const meetings = await db.meeting.findMany({ where: { organizerId, status: 'active' }, select: { roomName: true } });
  return meetings.map(({ roomName }) => roomName);
}
