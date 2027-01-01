import 'server-only';
import type { LobbyState } from '@/shared/types';
import { db } from './db';
import { decideEntry, mayBePresent, mayWriteTranscript, type AdmissionStatus, type EntryRefusal } from './entry-policy';
import type { Person } from './participant';

/** Waiting people poll every few seconds; anyone quieter than this has closed the tab. */
const WAITING_PRESENCE_MS = 20_000;
const MAX_WAITING_SHOWN = 100;

export type EntryResult =
  | { kind: 'admitted'; title: string; isHost: boolean }
  | { kind: 'waiting'; title: string }
  | { kind: 'not-found' | EntryRefusal };

export class HostOnlyError extends Error {
  constructor() {
    super('Only the host can do that.');
    this.name = 'HostOnlyError';
  }
}

const waitingSince = () => ({ gte: new Date(Date.now() - WAITING_PRESENCE_MS) });

const recordKey = (meetingId: string, participantId: string) => ({
  meetingId_participantId: { meetingId, participantId },
});

export async function requestEntry(roomName: string, person: Person): Promise<EntryResult> {
  const meeting = await db.meeting.findUnique({ where: { roomName } });
  if (!meeting) return { kind: 'not-found' };
  const record = await db.meetingParticipant.findUnique({ where: recordKey(meeting.id, person.id) });
  const decision = decideEntry(meeting, record, person, Date.now());

  switch (decision) {
    case 'wait':
      await saveRecord(meeting.id, person, 'pending');
      return { kind: 'waiting', title: meeting.title };
    case 'host':
    case 'admit':
      if (decision === 'admit') await saveRecord(meeting.id, person, 'admitted');
      await db.meeting.updateMany({ where: { id: meeting.id, status: 'scheduled' }, data: { status: 'active' } });
      return { kind: 'admitted', title: meeting.title, isHost: decision === 'host' };
    default:
      return { kind: decision };
  }
}

async function saveRecord(meetingId: string, person: Person, status: AdmissionStatus) {
  const data = { displayName: person.name, isGuest: person.isGuest, status, lastSeenAt: new Date() };
  const updated = await db.meetingParticipant.updateMany({
    where: { meetingId, participantId: person.id, status: { not: 'removed' } },
    data,
  });
  // If the host removed this person since we looked, the insert conflicts and entry fails closed.
  if (!updated.count) await db.meetingParticipant.create({ data: { meetingId, participantId: person.id, ...data } });
}

/** Answers a waiting person's poll, and keeps them visible to the host while they wait. */
export async function checkWaiting(roomName: string, personId: string): Promise<AdmissionStatus | 'ended' | 'not-found'> {
  const meeting = await db.meeting.findUnique({ where: { roomName }, select: { id: true, status: true } });
  if (!meeting) return 'not-found';
  if (meeting.status === 'ended') return 'ended';
  const stillWaiting = await db.meetingParticipant.updateMany({
    where: { meetingId: meeting.id, participantId: personId, status: 'pending' },
    data: { lastSeenAt: new Date() },
  });
  if (stillWaiting.count) return 'pending';
  const record = await db.meetingParticipant.findUnique({ where: recordKey(meeting.id, personId) });
  return (record?.status as AdmissionStatus | undefined) ?? 'not-found';
}

/** Resolves the meeting for its host, and refuses everyone else. */
export async function requireHost(roomName: string, userId: string) {
  const meeting = await db.meeting.findUnique({ where: { roomName } });
  if (!meeting || meeting.organizerId !== userId) throw new HostOnlyError();
  return meeting;
}

export async function getLobby(roomName: string, hostId: string): Promise<LobbyState> {
  const meeting = await requireHost(roomName, hostId);
  const waiting = await db.meetingParticipant.findMany({
    where: {
      meetingId: meeting.id,
      status: 'pending',
      lastSeenAt: waitingSince(),
    },
    orderBy: { createdAt: 'asc' },
    take: MAX_WAITING_SHOWN,
    select: { participantId: true, displayName: true, isGuest: true },
  });
  return { waitingRoom: meeting.waitingRoom, locked: meeting.locked, waiting };
}

/** The name is the one the host saw: somebody who changes it while waiting has not been let in. */
export async function admitWaiting(roomName: string, hostId: string, participantId: string, displayName: string) {
  const meeting = await requireHost(roomName, hostId);
  await db.meetingParticipant.updateMany({
    where: { meetingId: meeting.id, participantId, displayName, status: 'pending' },
    data: { status: 'admitted' },
  });
}

export async function denyWaiting(roomName: string, hostId: string, participantId: string) {
  const meeting = await requireHost(roomName, hostId);
  await db.meetingParticipant.updateMany({
    where: { meetingId: meeting.id, participantId, status: 'pending' },
    data: { status: 'denied' },
  });
}

export async function updateRoomSettings(
  roomName: string,
  hostId: string,
  settings: { waitingRoom?: boolean; locked?: boolean },
) {
  const { id } = await requireHost(roomName, hostId);
  const meeting = await db.meeting.update({ where: { id }, data: settings });
  if (!meeting.waitingRoom && !meeting.locked) {
    // The door is open now, so nobody should be left waiting at it.
    await db.meetingParticipant.updateMany({
      where: { meetingId: id, status: 'pending', lastSeenAt: waitingSince() },
      data: { status: 'admitted' },
    });
  }
}

export async function revokeEntry(roomName: string, hostId: string, participantId: string) {
  const meeting = await requireHost(roomName, hostId);
  await db.meetingParticipant.updateMany({
    where: { meetingId: meeting.id, participantId },
    data: { status: 'removed' },
  });
}

/** The meeting id when this person may add to its transcript, otherwise null. */
export async function transcriptMeetingId(roomName: string, personId: string) {
  const meeting = await db.meeting.findUnique({ where: { roomName } });
  if (!meeting) return null;
  const record = await db.meetingParticipant.findUnique({ where: recordKey(meeting.id, personId) });
  return mayWriteTranscript(meeting, record, personId, Date.now()) ? meeting.id : null;
}

export async function listRemoved(roomName: string, hostId: string) {
  const meeting = await requireHost(roomName, hostId);
  const removed = await db.meetingParticipant.findMany({
    where: { meetingId: meeting.id, status: 'removed' },
    select: { participantId: true },
  });
  return removed.map(({ participantId }) => participantId);
}

/** Checks somebody who has just connected, since their media token may be older than the host's decision. */
export async function checkPresence(roomName: string, personId: string): Promise<'allowed' | 'removed' | 'ended'> {
  const meeting = await db.meeting.findUnique({ where: { roomName } });
  if (!meeting || meeting.status === 'ended') return 'ended';
  const record = await db.meetingParticipant.findUnique({ where: recordKey(meeting.id, personId) });
  return mayBePresent(meeting, record, personId) ? 'allowed' : 'removed';
}
