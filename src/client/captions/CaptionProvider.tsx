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
import { ConnectionState, RoomEvent, type RemoteParticipant } from 'livekit-client';
import { addSpeaker } from '@/shared/speaker-color';
import type { CaptionPacket, IdentifiedLine } from '@/shared/types';
import { addToFeed, type FeedLine } from './feed';
import { TranscriptQueue, type SaveResult, type SaveStatus } from './transcript-queue';
import {
  CAPTION_NEED_TOPIC,
  CAPTION_TOPIC,
  parseCaption,
  parseCaptionNeed,
  sendCaption,
  sendCaptionNeed,
} from './transport';

/** People who read captions say so this often, which also covers anyone who joins later. */
const NEED_INTERVAL_MS = 5_000;
const NEED_EXPIRES_MS = 16_000;

type NewCaption = Pick<CaptionPacket, 'id' | 'type' | 'content' | 'language' | 'confidence' | 'final' | 'gestureType'>;

interface CaptionContextValue {
  lines: FeedLine[];
  /** Ids of everyone captioned so far, in the order they first spoke. */
  speakers: string[];
  /** Names of the other people who currently rely on captions. */
  neededBy: string[];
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

  // Receive captions, and track who needs them.
  useEffect(() => {
    const needs = new Map<string, { name: string; until: number }>();
    const refreshNeeds = () => {
      const now = Date.now();
      for (const [id, need] of needs) if (need.until < now) needs.delete(id);
      const names = [...needs.values()].map((need) => need.name);
      setNeededBy((current) => (current.join('\n') === names.join('\n') ? current : names));
    };
    const onData = (payload: Uint8Array, sender?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (!sender) return;
      const name = sender.name || 'Participant';
      if (topic === CAPTION_TOPIC) {
        const caption = parseCaption(payload);
        // Attribute the line to the authenticated sender, never to what the packet claims.
        if (caption) show({ ...caption, userId: sender.identity, userName: name });
      } else if (topic === CAPTION_NEED_TOPIC) {
        if (parseCaptionNeed(payload)) needs.set(sender.identity, { name, until: Date.now() + NEED_EXPIRES_MS });
        else needs.delete(sender.identity);
        refreshNeeds();
      }
    };
    const onLeft = (participant: RemoteParticipant) => {
      needs.delete(participant.identity);
      refreshNeeds();
    };
    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.ParticipantDisconnected, onLeft);
    const timer = setInterval(refreshNeeds, NEED_INTERVAL_MS);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.ParticipantDisconnected, onLeft);
      clearInterval(timer);
    };
  }, [room, show]);

  // Tell the room that this person is reading captions.
  useEffect(() => {
    if (!reading) return;
    const announce = (needed: boolean) => {
      if (room.state === ConnectionState.Connected) void sendCaptionNeed(room, needed).catch(() => {});
    };
    const announceNeed = () => announce(true);
    announceNeed();
    room.on(RoomEvent.Connected, announceNeed);
    const timer = setInterval(announceNeed, NEED_INTERVAL_MS);
    return () => {
      room.off(RoomEvent.Connected, announceNeed);
      clearInterval(timer);
      announce(false);
    };
  }, [reading, room]);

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
    () => ({ lines, speakers, neededBy, saveStatus, publish, flush }),
    [flush, lines, neededBy, publish, saveStatus, speakers],
  );
  return <CaptionContext value={value}>{children}</CaptionContext>;
}
