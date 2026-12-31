'use client';

import { useEffect } from 'react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/Button';

const POLL_MS = 3_000;

interface Props {
  roomName: string;
  title: string;
  userName: string;
  /** The host answered, or the meeting changed. Ask for entry again to find out how. */
  onAnswer: () => void;
  onLeave: () => void;
}

export function WaitingRoom({ roomName, title, userName, onAnswer, onLeave }: Props) {
  useEffect(() => {
    let answered = false;
    const poll = async () => {
      // A failed poll is retried by the next one.
      const response = await fetch(`/api/meetings/${encodeURIComponent(roomName)}/admission`, { cache: 'no-store' }).catch(() => null);
      if (!response?.ok || answered) return;
      const { status } = (await response.json()) as { status: string };
      if (status !== 'pending' && !answered) {
        answered = true;
        onAnswer();
      }
    };
    const timer = setInterval(() => void poll(), POLL_MS);
    return () => {
      answered = true;
      clearInterval(timer);
    };
  }, [onAnswer, roomName]);

  return (
    <main className="night grid min-h-dvh place-content-center px-6">
      <div className="max-w-lg space-y-5">
        <BrandLogo />
        <h1 className="text-3xl font-bold">Waiting for the host</h1>
        <p role="status" className="text-lg">
          The host of <strong>{title}</strong> has been told that {userName} is here. Keep this page open and you will
          join as soon as they let you in.
        </p>
        <Button variant="secondary" onClick={onLeave}>Leave</Button>
      </div>
    </main>
  );
}
