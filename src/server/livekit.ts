import 'server-only';
import { AccessToken, RoomServiceClient, ServerError, TrackSource, WebhookReceiver } from 'livekit-server-sdk';
import { getLiveKitEnvironment } from './env';

export interface LiveKitParticipantTokenInput {
  roomName: string;
  participantId: string;
  participantName: string;
  isHost: boolean;
  isGuest: boolean;
}

/**
 * The token only has to survive the initial connection. LiveKit gives everybody
 * who connects a fresh one that it alone controls, so a token is never proof that
 * somebody may still be here: the webhook route checks each arrival instead.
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

/** LiveKit does not open rooms by itself, so a room that was ended stays closed. */
export async function openLiveKitRoom(roomName: string) {
  await roomService().createRoom({ name: roomName });
}

/** The event LiveKit sent, or null when the request is not really from our LiveKit server. */
export async function readLiveKitEvent(body: string, authorization: string | null) {
  const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = getLiveKitEnvironment();
  return new WebhookReceiver(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
    .receive(body, authorization ?? undefined)
    .catch(() => null);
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

/** Disconnects any of these people who are in the room. */
export async function removeIfPresent(roomName: string, participantIds: string[]) {
  if (participantIds.length === 0) return;
  await ignoreMissing((async () => {
    const present = await roomService().listParticipants(roomName);
    await Promise.all(present
      .filter(({ identity }) => participantIds.includes(identity))
      .map(({ identity }) => removeLiveKitParticipant(roomName, identity)));
  })());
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
