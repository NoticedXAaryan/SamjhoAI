import type { Room } from 'livekit-client';
import type { CaptionPacket } from '@/shared/types';
import { CaptionPacketSchema } from '@/shared/validation';

export const CAPTION_TOPIC = 'samjho-caption-v1';
export const CAPTION_NEED_TOPIC = 'samjho-caption-need-v1';
export const UNCAPTIONED_TOPIC = 'samjho-uncaptioned-v1';

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)) as Uint8Array<ArrayBuffer>;

/**
 * Finished lines are sent reliably. Mid-phrase updates are not: a late one is
 * worthless, and retransmitting it would delay the words after it.
 */
export function sendCaption(room: Room, caption: CaptionPacket) {
  return room.localParticipant.publishData(encode(caption), {
    reliable: caption.final,
    topic: CAPTION_TOPIC,
  });
}

export function sendCaptionNeed(room: Room, needed: boolean) {
  return room.localParticipant.publishData(encode({ needed }), {
    reliable: true,
    topic: CAPTION_NEED_TOPIC,
  });
}

/** Tells readers that this person is talking and will not appear in the captions. */
export function sendUncaptioned(room: Room, uncaptioned: boolean) {
  return room.localParticipant.publishData(encode({ uncaptioned }), {
    reliable: true,
    topic: UNCAPTIONED_TOPIC,
  });
}

function parseJson(payload: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
}

export function parseCaption(payload: Uint8Array): CaptionPacket | null {
  return CaptionPacketSchema.safeParse(parseJson(payload)).data ?? null;
}

export function parseCaptionNeed(payload: Uint8Array): boolean {
  return (parseJson(payload) as { needed?: unknown } | null)?.needed === true;
}

export function parseUncaptioned(payload: Uint8Array): boolean {
  return (parseJson(payload) as { uncaptioned?: unknown } | null)?.uncaptioned === true;
}
