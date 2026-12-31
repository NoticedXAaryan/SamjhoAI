import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getGuestSessionSecret } from './env';

/**
 * Guests have no account. They carry one signed, HttpOnly cookie holding a
 * separate credential for each room they have joined, so a second meeting does
 * not replace the first and no credential is valid for another room.
 */
export const GUEST_COOKIE_NAME = 'samjho_guest';
const TTL_SECONDS = 12 * 60 * 60;
const MAX_ROOMS = 8;

const GuestSessionSchema = z.object({
  guestId: z.string(),
  displayName: z.string(),
  roomName: z.string(),
  expiresAt: z.number(),
});
const JarSchema = z.object({ sessions: z.array(GuestSessionSchema) });

export type GuestSession = z.infer<typeof GuestSessionSchema>;

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function encodeJar(sessions: GuestSession[], secret: string) {
  const payload = Buffer.from(JSON.stringify({ sessions })).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

/** The unexpired sessions in a cookie; empty when it is missing, malformed or tampered with. */
export function decodeJar(value: string | undefined, now = Date.now(), secret = getGuestSessionSecret()) {
  const [payload, signature] = value?.split('.') ?? [];
  if (!payload || !signature) return [];
  const supplied = Buffer.from(signature);
  const expected = Buffer.from(sign(payload, secret));
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return [];
  const jar = JarSchema.safeParse(JSON.parse(Buffer.from(payload, 'base64url').toString()));
  return jar.success ? jar.data.sessions.filter((session) => session.expiresAt > now) : [];
}

/** Adds or renews this room's credential, keeping the guest's id if they already had one. */
export function upsertGuestSession({
  existingValue,
  roomName,
  displayName,
  now = Date.now(),
  secret = getGuestSessionSecret(),
}: {
  existingValue?: string;
  roomName: string;
  displayName: string;
  now?: number;
  secret?: string;
}) {
  const current = decodeJar(existingValue, now, secret);
  const session: GuestSession = {
    guestId: current.find((item) => item.roomName === roomName)?.guestId ?? `guest_${randomUUID()}`,
    displayName,
    roomName,
    expiresAt: now + TTL_SECONDS * 1000,
  };
  const sessions = [session, ...current.filter((item) => item.roomName !== roomName)].slice(0, MAX_ROOMS);
  return {
    session,
    cookie: {
      name: GUEST_COOKIE_NAME,
      value: encodeJar(sessions, secret),
      options: {
        httpOnly: true,
        sameSite: 'lax' as const,
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: TTL_SECONDS,
      },
    },
  };
}

export async function getGuestSession(roomName: string) {
  const value = (await cookies()).get(GUEST_COOKIE_NAME)?.value;
  return decodeJar(value).find((session) => session.roomName === roomName) ?? null;
}
