import type { Person } from './participant';

/** A denied person may knock again after this long, so a host's mis-click is recoverable. */
export const DENIED_COOLDOWN_MS = 30_000;
/** Captions still in flight when the host ends a meeting are accepted for this long. */
export const TRANSCRIPT_GRACE_MS = 60_000;

export type AdmissionStatus = 'pending' | 'admitted' | 'denied' | 'removed';

export interface EntryMeeting {
  organizerId: string;
  status: string;
  endedAt: Date | null;
  waitingRoom: boolean;
  locked: boolean;
}

export interface EntryRecord {
  status: string;
  displayName: string;
  updatedAt: Date;
}

export type EntryRefusal = 'ended' | 'locked' | 'denied' | 'removed';
export type EntryDecision = 'host' | 'admit' | 'wait' | EntryRefusal;

/** Decides whether somebody may be given a media token right now. */
export function decideEntry(
  meeting: EntryMeeting,
  record: EntryRecord | null,
  person: Person,
  now: number,
): EntryDecision {
  if (meeting.status === 'ended') return 'ended';
  if (!person.isGuest && person.id === meeting.organizerId) return 'host';
  if (record?.status === 'removed') return 'removed';
  if (record?.status === 'denied' && now - record.updatedAt.getTime() < DENIED_COOLDOWN_MS) return 'denied';

  // A guest who was let in and comes back under a new name is, to the host, a new person.
  const renamed = person.isGuest && record?.displayName !== person.name;
  if (record?.status === 'admitted' && !(meeting.waitingRoom && renamed)) return 'admit';

  if (meeting.locked) return 'locked';
  return meeting.waitingRoom ? 'wait' : 'admit';
}

/** Whether somebody may be connected to an open meeting. */
export function mayBePresent(meeting: EntryMeeting, record: EntryRecord | null, personId: string) {
  return personId === meeting.organizerId || record?.status === 'admitted';
}

/** Whether somebody may still add lines to the meeting's transcript. */
export function mayWriteTranscript(
  meeting: EntryMeeting,
  record: EntryRecord | null,
  personId: string,
  now: number,
) {
  if (meeting.status === 'ended' && now - (meeting.endedAt?.getTime() ?? 0) > TRANSCRIPT_GRACE_MS) return false;
  return mayBePresent(meeting, record, personId);
}
