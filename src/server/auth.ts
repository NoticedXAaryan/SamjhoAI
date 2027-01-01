import { APIError, betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nextCookies } from 'better-auth/next-js';
import { headers } from 'next/headers';
import { DisplayNameSchema } from '@/shared/validation';
import { db } from './db';
import { getAuthEnvironment } from './env';
import { deleteLiveKitRoom } from './livekit';
import { sendMail } from './mail';
import { listActiveRooms } from './meetings';

/** Set by the proxy on every request. Sign-in attempts are limited by this address. */
export const CLIENT_ADDRESS_HEADER = 'x-samjho-client-address';

const authEnvironment = getAuthEnvironment();

/** Accounts follow the same rules for names as guests do. */
function checkName(name: unknown) {
  const result = DisplayNameSchema.safeParse(name);
  if (!result.success) throw new APIError('BAD_REQUEST', { message: result.error.issues[0].message });
  return result.data;
}

export const auth = betterAuth({
  appName: 'Samjho',
  baseURL: authEnvironment.BETTER_AUTH_URL,
  secret: authEnvironment.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    // Whoever knew the old password is signed out too.
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      // Not awaited: a slower answer would reveal that the address has an account.
      void sendMail({
        to: user.email,
        subject: 'Choose a new Samjho password',
        // No name: anyone can sign up with somebody else's address and choose one that reads like a message.
        text: `Hello,\n\nChoose a new password here. The link works for one hour:\n${url}\n\nIf you did not ask for this, ignore this email. Your password has not changed.\n`,
      }).catch((error) => console.error('Password reset email could not be sent:', error));
    },
  },
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        for (const roomName of await listActiveRooms(user.id)) await deleteLiveKitRoom(roomName);
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async ({ path, body }) => {
      // Better Auth would accept a recent sign-in instead, which an unlocked laptop also has.
      if (path === '/delete-user' && !body?.password) throw new APIError('BAD_REQUEST', { message: 'Enter your password.' });
    }),
  },
  databaseHooks: {
    user: {
      create: { before: async (user) => ({ data: { ...user, name: checkName(user.name), image: null } }) },
      update: { before: async (user) => ({
          // Samjho has no profile pictures, so nobody can store something else there.
          data: { ...user, ...('name' in user && { name: checkName(user.name) }), ...('image' in user && { image: null }) },
        }) },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    database: { joins: true },
    ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS_HEADER] },
  },
  plugins: [nextCookies()],
});

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}
