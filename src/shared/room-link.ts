import { RoomNameSchema } from './validation';

/** Accepts a meeting code or a whole pasted link, and returns the code. */
export function parseRoomLink(input: string) {
  const text = input.trim();
  const candidate = /\/meeting\/([^/?#\s]+)/.exec(text)?.[1] ?? text.toLowerCase();
  return RoomNameSchema.safeParse(candidate).data ?? null;
}
