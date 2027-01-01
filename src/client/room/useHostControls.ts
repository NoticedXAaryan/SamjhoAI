'use client';

import { useCallback, useEffect, useState } from 'react';
import type { LobbyState } from '@/shared/types';

const POLL_MS = 3_000;

export type HostAction =
  | { action: 'admit'; participantId: string; displayName: string }
  | { action: 'deny' | 'remove' | 'mute'; participantId: string }
  | { action: 'settings'; waitingRoom?: boolean; locked?: boolean };

/** The state of the door, and the controls for it. Idle for anyone who is not the host. */
export function useHostControls(roomName: string, isHost: boolean) {
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [error, setError] = useState('');

  const request = useCallback(async (init?: RequestInit) => {
    const response = await fetch(`/api/meetings/${encodeURIComponent(roomName)}/host`, { cache: 'no-store', ...init });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error ?? 'That did not go through. Try again.');
    setLobby(body as LobbyState);
  }, [roomName]);

  useEffect(() => {
    if (!isHost) return;
    // A missed poll is retried by the next one, so it is not worth interrupting the host.
    const poll = () => void request().catch(() => {});
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, [isHost, request]);

  const act = useCallback(async (action: HostAction) => {
    setError('');
    try {
      await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That did not go through. Try again.');
    }
  }, [request]);

  return { lobby, act, error, clearError: () => setError('') };
}

export type HostControls = ReturnType<typeof useHostControls>;
