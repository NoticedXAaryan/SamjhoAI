import 'server-only';
import { getSession } from './auth';
import { getGuestSession } from './guest-session';

export interface Person {
  id: string;
  name: string;
  isGuest: boolean;
}

/** The verified account, or the guest credential for this room, behind the current request. */
export async function getPerson(roomName: string): Promise<Person | null> {
  const session = await getSession();
  if (session) return { id: session.user.id, name: session.user.name, isGuest: false };
  const guest = await getGuestSession(roomName);
  return guest && { id: guest.guestId, name: guest.displayName, isGuest: true };
}
