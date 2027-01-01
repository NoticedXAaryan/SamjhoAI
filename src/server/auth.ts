import { APIError, betterAuth } from 'better-auth';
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
        text: `Hello ${user.name},\n\nChoose a new password here. The link works for one hour:\n${url}\n\nIf you did not ask for this, ignore this email. Your password has not changed.\n`,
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
  databaseHooks: {
    user: {
      create: { before: async (user) => ({ data: { ...user, name: checkName(user.name) } }) },
      update: { before: async (user) => ({ data: 'name' in user ? { ...user, name: checkName(user.name) } : user }) },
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
