'use client';

import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { LocalUserChoices } from '@livekit/components-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/Button';
import type { Departure, RoomAccess } from './MeetingRoom';
import { PreJoin } from './PreJoin';
import { WaitingRoom } from './WaitingRoom';

// The room reads browser storage and devices as it starts, so it never renders on the server.
const MeetingRoom = dynamic(() => import('./MeetingRoom').then((module) => module.MeetingRoom), { ssr: false });

type Stage =
  | { name: 'pre-join' }
  | { name: 'requesting' }
  | { name: 'waiting'; userName: string }
  | { name: 'in-room'; access: RoomAccess }
  | { name: 'outside'; departure: Departure };

interface Props {
  roomName: string;
  title: string;
  serverUrl: string;
  /** Null for somebody without an account. */
  accountName: string | null;
}

export function MeetingEntry({ roomName, title, serverUrl, accountName }: Props) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ name: 'pre-join' });
  const [choices, setChoices] = useState<LocalUserChoices | null>(null);

  const requestEntry = useCallback(async (displayName: string) => {
    setStage({ name: 'requesting' });
    try {
      const response = await fetch('/api/livekit/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ roomName, displayName }),
      });
      const body = await response.json().catch(() => ({}));
      if (body.waiting) setStage({ name: 'waiting', userName: body.userName });
      else if (response.ok && body.token) setStage({ name: 'in-room', access: body as RoomAccess });
      else {
        setStage({
          name: 'outside',
          departure: {
            message: body.error ?? 'The meeting could not be joined. Try again in a moment.',
            canRejoin: body.reason !== 'removed' && body.reason !== 'ended',
          },
        });
      }
    } catch {
      setStage({
        name: 'outside',
        departure: { message: 'The meeting could not be reached. Check your internet connection.', canRejoin: true },
      });
    }
  }, [roomName]);

  const displayName = choices?.username ?? '';
  const askAgain = useCallback(() => void requestEntry(displayName), [displayName, requestEntry]);
  const leave = useCallback(() => router.push(accountName ? '/dashboard' : '/'), [accountName, router]);
  const disconnected = useCallback((departure: Departure) => setStage({ name: 'outside', departure }), []);

  if (stage.name === 'in-room' && choices) {
    return (
      <MeetingRoom
        roomName={roomName}
        serverUrl={serverUrl}
        access={stage.access}
        choices={choices}
        onLeave={leave}
        onEnded={() => router.push(`/meeting/${roomName}/transcript`)}
        onDisconnected={disconnected}
      />
    );
  }
  if (stage.name === 'waiting') {
    return <WaitingRoom roomName={roomName} title={title} userName={stage.userName} onAnswer={askAgain} onLeave={leave} />;
  }
  if (stage.name === 'pre-join') {
    return (
      <PreJoin
        title={title}
        signedIn={accountName !== null}
        defaults={{ username: accountName ?? '' }}
        onSubmit={(nextChoices) => {
          setChoices(nextChoices);
          void requestEntry(nextChoices.username);
        }}
      />
    );
  }
  return (
    <main className="grid min-h-dvh place-content-center px-6">
      <div className="max-w-lg space-y-5">
        <BrandLogo />
        {stage.name === 'outside' ? (
          <>
            <h1 className="text-3xl font-bold">You are not in the meeting</h1>
            <p role="alert" className="text-lg">{stage.departure.message}</p>
            <div className="flex gap-3">
              {stage.departure.canRejoin && <Button onClick={askAgain}>Try again</Button>}
              <Button variant="secondary" onClick={leave}>{accountName ? 'Back to your meetings' : 'Go to the home page'}</Button>
            </div>
          </>
        ) : (
          <p role="status" className="text-lg">Joining {title}…</p>
        )}
      </div>
    </main>
  );
}
