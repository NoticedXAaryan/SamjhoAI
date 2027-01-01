import { NextRequest, NextResponse } from 'next/server';
import { admitWaiting, denyWaiting, getLobby, HostOnlyError, listRemoved, requireHost, revokeEntry, updateRoomSettings } from '@/server/admission';
import { getSession } from '@/server/auth';
import { muteLiveKitMicrophone, removeIfPresent, removeLiveKitParticipant } from '@/server/livekit';
import { HostActionSchema, RoomNameSchema } from '@/shared/validation';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ roomName: string }> };

/** Runs an optional change as the host, then answers with the current state of the door. */
async function handle({ params }: Context, change?: (roomName: string, hostId: string) => Promise<void>) {
  try {
    const parsed = RoomNameSchema.safeParse((await params).roomName);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid meeting link.' }, { status: 400 });
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await change?.(parsed.data, session.user.id);
    return NextResponse.json(await getLobby(parsed.data, session.user.id), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof HostOnlyError) return NextResponse.json({ error: error.message }, { status: 403 });
    console.error('Host control failed:', error);
    return NextResponse.json({ error: 'That did not go through. Try again.' }, { status: 500 });
  }
}

/** Polled by the host's page. The webhook keeps removed people out; this covers a missed one. */
export function GET(_req: NextRequest, context: Context) {
  return handle(context, async (roomName, hostId) => {
    const removed = await listRemoved(roomName, hostId);
    await removeIfPresent(roomName, removed).catch((error) => {
      console.error('Removed participants could not be checked:', error);
    });
  });
}

export async function POST(req: NextRequest, context: Context) {
  const parsed = HostActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Unknown host action.' }, { status: 400 });
  const input = parsed.data;

  return handle(context, async (roomName, hostId) => {
    switch (input.action) {
      case 'admit':
        return admitWaiting(roomName, hostId, input.participantId, input.displayName);
      case 'deny':
        return denyWaiting(roomName, hostId, input.participantId);
      case 'settings':
        return updateRoomSettings(roomName, hostId, { waitingRoom: input.waitingRoom, locked: input.locked });
      case 'remove':
        // Revoke first: if the media server is unreachable they still cannot rejoin.
        await revokeEntry(roomName, hostId, input.participantId);
        return removeLiveKitParticipant(roomName, input.participantId);
      case 'mute':
        await requireHost(roomName, hostId);
        return muteLiveKitMicrophone(roomName, input.participantId);
    }
  });
}
