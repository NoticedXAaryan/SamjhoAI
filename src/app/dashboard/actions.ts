'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/server/auth';
import { requireHost } from '@/server/admission';
import { deleteLiveKitRoom } from '@/server/livekit';
import * as meetings from '@/server/meetings';
import { MeetingStartSchema, MeetingTitleSchema, RoomNameSchema, validate } from '@/shared/validation';

async function requireUserId() {
  const session = await getSession();
  if (!session) throw new Error('Unauthorized');
  return session.user.id;
}

export async function createMeeting(input: { title?: string; startsAt?: string; waitingRoom: boolean }) {
  const organizerId = await requireUserId();
  const { roomName } = await meetings.createMeeting({
    organizerId,
    title: validate(MeetingTitleSchema, input.title || undefined),
    startsAt: input.startsAt ? new Date(validate(MeetingStartSchema, input.startsAt)) : undefined,
    waitingRoom: input.waitingRoom === true,
  });
  revalidatePath('/dashboard');
  return roomName;
}

/** Safe to retry: a second call finishes whatever the first did not. */
export async function endMeeting(rawRoomName: string) {
  const roomName = validate(RoomNameSchema, rawRoomName);
  const userId = await requireUserId();
  await requireHost(roomName, userId);
  await meetings.markMeetingEnded(roomName, userId);
  await deleteLiveKitRoom(roomName);
  revalidatePath('/dashboard');
}

export async function deleteMeeting(rawRoomName: string) {
  const roomName = validate(RoomNameSchema, rawRoomName);
  await meetings.deleteEndedMeeting(roomName, await requireUserId());
  revalidatePath('/dashboard');
}
