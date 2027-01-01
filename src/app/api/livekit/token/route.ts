import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/server/auth';
import { requestEntry } from '@/server/admission';
import type { EntryRefusal } from '@/server/entry-policy';
import { GUEST_COOKIE_NAME, upsertGuestSession } from '@/server/guest-session';
import { createLiveKitParticipantToken, openLiveKitRoom } from '@/server/livekit';
import { DisplayNameSchema, RoomNameSchema } from '@/shared/validation';

export const dynamic = 'force-dynamic';

const refusals: Record<EntryRefusal | 'not-found', { status: number; error: string }> = {
  'not-found': { status: 404, error: 'Meeting not found. Check the link and try again.' },
  ended: { status: 410, error: 'Meeting has already ended.' },
  locked: { status: 423, error: 'The host has locked this meeting. Ask them to unlock it, then try again.' },
  denied: { status: 403, error: 'The host did not let you in. You can ask again in a moment.' },
  removed: { status: 403, error: 'The host removed you from this meeting.' },
};

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();

    const body = await req.json().catch(() => null);
    const parsed = RoomNameSchema.safeParse(body?.roomName);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid meeting link.' }, { status: 400 });
    }
    const room = parsed.data;

    const authenticatedUser = session?.user;
    const parsedGuestName = DisplayNameSchema.safeParse(body?.displayName);
    if (!authenticatedUser && !parsedGuestName.success) {
      return NextResponse.json(
        { error: parsedGuestName.error.issues[0]?.message || 'Enter a valid display name.' },
        { status: 400 },
      );
    }

    const guest = authenticatedUser
      ? null
      : upsertGuestSession({
          existingValue: (await cookies()).get(GUEST_COOKIE_NAME)?.value,
          roomName: room,
          displayName: parsedGuestName.data!,
        });
    const participantId = authenticatedUser?.id ?? guest!.session.guestId;
    const participantName = authenticatedUser?.name ?? guest!.session.displayName;
    const isGuest = !authenticatedUser;

    const entry = await requestEntry(room, { id: participantId, name: participantName, isGuest });

    let response: NextResponse;
    if (entry.kind === 'admitted') {
      await openLiveKitRoom(room);
      const token = await createLiveKitParticipantToken({
        roomName: room, participantId, participantName, isHost: entry.isHost, isGuest,
      });
      response = NextResponse.json({
        token, title: entry.title, isHost: entry.isHost, userId: participantId, userName: participantName, isGuest,
      });
    } else if (entry.kind === 'waiting') {
      response = NextResponse.json({ waiting: true, title: entry.title, userName: participantName }, { status: 202 });
    } else {
      const { status, error } = refusals[entry.kind];
      response = NextResponse.json({ error, reason: entry.kind }, { status });
    }

    response.headers.set('Cache-Control', 'no-store');
    // A waiting guest needs the credential too: it is what the host's decision is tied to.
    if (guest && (entry.kind === 'admitted' || entry.kind === 'waiting')) {
      response.cookies.set(guest.cookie.name, guest.cookie.value, guest.cookie.options);
    }
    return response;
  } catch (error) {
    console.error('Failed to generate LiveKit token:', error);
    return NextResponse.json({ error: 'Unable to join meeting.' }, { status: 500 });
  }
}
