'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRoomContext } from '@livekit/components-react';
import { ConnectionState, RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';
import { addSpeaker } from '@/shared/speaker-color';
import type { CaptionPacket, IdentifiedLine } from '@/shared/types';
import { addToFeed, type FeedLine } from './feed';
import { TranscriptQueue, type SaveResult, type SaveStatus } from './transcript-queue';
import {
  CAPTION_NEED_TOPIC,
  CAPTION_TOPIC,
  parseCaption,
  parseCaptionNeed,
  parseUncaptioned,
  sendCaption,
  sendCaptionNeed,
  sendUncaptioned,
  UNCAPTIONED_TOPIC,
} from './transport';

/** People say what they need, or cannot give, this often, which also covers anyone who joins later. */
const NEED_INTERVAL_MS = 5_000;
const NEED_EXPIRES_MS = 16_000;

type NewCaption = Pick<CaptionPacket, 'id' | 'type' | 'content' | 'language' | 'confidence' | 'final' | 'gestureType'>;

interface CaptionContextValue {
  lines: FeedLine[];
  /** Ids of everyone captioned so far, in the order they first spoke. */
  speakers: string[];
  /** Names of the other people who currently rely on captions. */
  neededBy: string[];
  /** Ids of the people whose speech will not appear in the captions. */
  uncaptioned: string[];
  saveStatus: SaveStatus;
  publish: (caption: NewCaption) => void;
  /** Saves every pending transcript line now. */
  flush: () => Promise<void>;
}

const CaptionContext = createContext<CaptionContextValue | null>(null);

export function useCaptions() {
  const value = useContext(CaptionContext);
  if (!value) throw new Error('useCaptions must be used inside CaptionProvider.');
  return value;
}

async function saveLines(roomName: string, lines: IdentifiedLine[]): Promise<SaveResult> {
  const response = await fetch(`/api/meetings/${encodeURIComponent(roomName)}/transcript`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lines }),
    // Lets the last words finish saving after the tab closes.
    keepalive: true,
  });
  if (response.ok) return 'saved';
  return response.status >= 500 || response.status === 429 ? 'retry' : 'refused';
}

/** Repeats something to the room while `active`, and says once when it stops being true. */
function useAnnouncement(active: boolean, send: (room: Room, value: boolean) => Promise<void>) {
  const room = useRoomContext();
  useEffect(() => {
    if (!active) return;
    const announce = (value: boolean) => {
      if (room.state === ConnectionState.Connected) void send(room, value).catch(() => {});
    };
    const repeat = () => announce(true);
    repeat();
    room.on(RoomEvent.Connected, repeat);
    const timer = setInterval(repeat, NEED_INTERVAL_MS);
    return () => {
      room.off(RoomEvent.Connected, repeat);
      clearInterval(timer);
      announce(false);
    };
  }, [active, room, send]);
}

/** Tells readers, while `active`, that this person's speech is not in the captions. */
export function useUncaptionedNotice(active: boolean) {
  useAnnouncement(active, sendUncaptioned);
}

/** What other people last said about themselves, forgotten when they leave or go quiet. */
class Announcements {
  private readonly until = new Map<string, number>();

  set(id: string, active: boolean) {
    if (active) this.until.set(id, Date.now() + NEED_EXPIRES_MS);
    else this.until.delete(id);
  }

  current() {
    const now = Date.now();
    for (const [id, until] of this.until) if (until < now) this.until.delete(id);
    return [...this.until.keys()];
  }
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((value, index) => value === b[index]);

interface Props {
  roomName: string;
  userId: string;
  userName: string;
  /** This person is reading captions, so everyone else's speech should be captioned. */
  reading: boolean;
  children: ReactNode;
}

export function CaptionProvider({ roomName, userId, userName, reading, children }: Props) {
  const room = useRoomContext();
  const [lines, setLines] = useState<FeedLine[]>([]);
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('ok');
  const [neededBy, setNeededBy] = useState<string[]>([]);
  const [uncaptioned, setUncaptioned] = useState<string[]>([]);
  const queue = useRef<TranscriptQueue | null>(null);

  useEffect(() => {
    const current = new TranscriptQueue((batch) => saveLines(roomName, batch), setSaveStatus);
    queue.current = current;
    const flush = () => void current.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [roomName]);

  const show = useCallback((caption: CaptionPacket) => {
    setLines((current) => addToFeed(current, caption, Date.now()));
    setSpeakers((current) => addSpeaker(current, caption.userId));
  }, []);

  // Receive captions, and track who needs them and who is missing from them.
  useEffect(() => {
    const needs = new Announcements();
    const missing = new Announcements();
    const refresh = () => {
      const names = needs.current().map((id) => room.remoteParticipants.get(id)?.name || 'Participant');
      setNeededBy((current) => (sameList(current, names) ? current : names));
      const ids = missing.current();
      setUncaptioned((current) => (sameList(current, ids) ? current : ids));
    };
    const onData = (payload: Uint8Array, sender?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (!sender) return;
      if (topic === CAPTION_TOPIC) {
        const caption = parseCaption(payload);
        // Who said it, and when, come from the connection and never from what the packet claims.
        if (caption) show({ ...caption, userId: sender.identity, userName: sender.name || 'Participant', timestamp: Date.now() });
        return;
      }
      if (topic === CAPTION_NEED_TOPIC) needs.set(sender.identity, parseCaptionNeed(payload));
      else if (topic === UNCAPTIONED_TOPIC) missing.set(sender.identity, parseUncaptioned(payload));
      refresh();
    };
    const onLeft = ({ identity }: RemoteParticipant) => {
      needs.set(identity, false);
      missing.set(identity, false);
      refresh();
    };
    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.ParticipantDisconnected, onLeft);
    const timer = setInterval(refresh, NEED_INTERVAL_MS);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.ParticipantDisconnected, onLeft);
      clearInterval(timer);
    };
  }, [room, show]);

  useAnnouncement(reading, sendCaptionNeed);

  const publish = useCallback((caption: NewCaption) => {
    const packet: CaptionPacket = { ...caption, userId, userName, timestamp: Date.now() };
    show(packet);
    // A dropped live packet is not retried: finished lines are still saved below.
    void sendCaption(room, packet).catch(() => {});
    if (packet.final) {
      const { final: _final, ...line } = packet;
      queue.current?.add(line);
    }
  }, [room, show, userId, userName]);

  const flush = useCallback(async () => queue.current?.flush(), []);

  const value = useMemo(
    () => ({ lines, speakers, neededBy, uncaptioned, saveStatus, publish, flush }),
    [flush, lines, neededBy, publish, saveStatus, speakers, uncaptioned],
  );
  return <CaptionContext value={value}>{children}</CaptionContext>;
}
