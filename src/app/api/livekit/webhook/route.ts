import { NextRequest, NextResponse } from 'next/server';
import { checkPresence } from '@/server/admission';
import { deleteLiveKitRoom, readLiveKitEvent, removeLiveKitParticipant } from '@/server/livekit';

/**
 * LiveKit reports every arrival here, and anyone the host removed, or who comes
 * back to an ended meeting, is disconnected again. Checking before the token is
 * issued is not enough: LiveKit renews tokens without asking this app.
 */
export async function POST(req: NextRequest) {
  const event = await readLiveKitEvent(await req.text(), req.headers.get('authorization'));
  if (!event) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const roomName = event.room?.name;
  const personId = event.participant?.identity;
  if (event.event !== 'participant_joined' || !roomName || !personId) return new NextResponse(null, { status: 204 });

  try {
    const presence = await checkPresence(roomName, personId);
    if (presence === 'ended') await deleteLiveKitRoom(roomName);
    if (presence === 'removed') await removeLiveKitParticipant(roomName, personId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('An arrival could not be checked:', error);
    // LiveKit tries again.
    return NextResponse.json({ error: 'Try again.' }, { status: 500 });
  }
}
