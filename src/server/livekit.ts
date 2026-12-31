import 'server-only';
import { AccessToken, RoomServiceClient, TrackSource, ServerError } from 'livekit-server-sdk';
import { getLiveKitEnvironment } from './env';

export interface LiveKitParticipantTokenInput {
  roomName: string;
  participantId: string;
  participantName: string;
  isHost: boolean;
  isGuest: boolean;
}

/**
 * The token only has to survive the initial connection: LiveKit refreshes it for
 * connected participants, and the app requests a new one for every retry. Keeping
 * it short limits how long a removed participant could reuse it.
 */
const TOKEN_TTL = '5m';

export async function createLiveKitParticipantToken(input: LiveKitParticipantTokenInput) {
  const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = getLiveKitEnvironment();
  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    // Stable per person, so a refresh replaces the old connection instead of
    // leaving a ghost, and moderation can address people by id.
    identity: input.participantId,
    name: input.participantName,
    metadata: JSON.stringify({
      userId: input.participantId,
      isHost: input.isHost,
      isGuest: input.isGuest,
    }),
    ttl: TOKEN_TTL,
  });

  token.addGrant({
    roomJoin: true,
    room: input.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });
  return token.toJwt();
}

function roomService() {
  const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL } = getLiveKitEnvironment();
  return new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
}

/** The room or person being gone already is the outcome the caller wanted. */
async function ignoreMissing(operation: Promise<unknown>) {
  try {
    await operation;
  } catch (error) {
    if (!(error instanceof ServerError && error.code === 'not_found')) throw error;
  }
}

export async function deleteLiveKitRoom(roomName: string) {
  await ignoreMissing(roomService().deleteRoom(roomName));
}

export async function removeLiveKitParticipant(roomName: string, participantId: string) {
  await ignoreMissing(roomService().removeParticipant(roomName, participantId));
}

export async function muteLiveKitMicrophone(roomName: string, participantId: string) {
  const service = roomService();
  await ignoreMissing((async () => {
    const participant = await service.getParticipant(roomName, participantId);
    const microphone = participant.tracks.find((track) => track.source === TrackSource.MICROPHONE);
    if (microphone && !microphone.muted) {
      await service.mutePublishedTrack(roomName, participantId, microphone.sid, true);
    }
  })());
}
