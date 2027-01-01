import { z } from 'zod';
import { MAX_PHRASE_LENGTH } from './gestures';

export const MeetingTitleSchema = z.string().trim().min(1).max(100).optional();

export const MeetingStartSchema = z.iso.datetime().refine((value) => {
  const time = new Date(value).getTime();
  const now = Date.now();
  return time >= now - 2 * 60 * 1000 && time <= now + 366 * 24 * 60 * 60 * 1000;
}, 'Choose a start time from now through the next year.');

export const RoomNameSchema = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[a-z0-9-]+$/, 'Invalid room code format');

/** What a guest or an account is called in a meeting. */
export const DisplayNameSchema = z
  .string()
  .trim()
  .min(2, 'Enter a display name with at least 2 characters.')
  .max(80, 'Display name must be 80 characters or fewer.')
  .regex(/^[^<>\u0000-\u001f\u007f]+$/, 'Display name contains unsupported characters.');

export const TranscriptLineSchema = z.object({
  timestamp: z.number().min(0).max(8.64e15),
  type: z.enum(['speech', 'gesture']),
  content: z.string().min(1).max(5000),
  userId: z.string().min(1),
  userName: z.string().min(1).max(200),
  language: z.string().min(1).max(10),
  confidence: z.number().min(0).max(1),
  gestureType: z.string().max(50).optional(),
});

const isReadable = (line: { type: string; content: string }) => line.type !== 'gesture' || line.content.length <= MAX_PHRASE_LENGTH;

export const CaptionPacketSchema = TranscriptLineSchema.extend({
  id: z.string().uuid(),
  /** False while the speaker is still mid-phrase; the same id is sent again until final. */
  final: z.boolean().default(true),
}).refine(isReadable);

export const TranscriptBatchSchema = z.object({
  lines: z.array(TranscriptLineSchema.extend({ id: z.string().uuid() }).refine(isReadable)).min(1).max(50),
});

const ParticipantIdSchema = z.string().min(1).max(100);

export const HostActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('admit'), participantId: ParticipantIdSchema, displayName: z.string().max(200) }),
  z.object({ action: z.literal('deny'), participantId: ParticipantIdSchema }),
  z.object({ action: z.literal('remove'), participantId: ParticipantIdSchema }),
  z.object({ action: z.literal('mute'), participantId: ParticipantIdSchema }),
  z.object({
    action: z.literal('settings'),
    waitingRoom: z.boolean().optional(),
    locked: z.boolean().optional(),
  }),
]);

/** Returns the parsed value, or throws the first problem as a readable message. */
export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(result.error.issues[0].message);
  return result.data;
}
