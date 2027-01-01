'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GridLayout, TrackLoop, TrackRefContext, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Tile } from './Tile';

/** Phones and tablets. */
const NARROW = '(max-width: 63.99rem)';

function useIsNarrow() {
  return useSyncExternalStore((onChange) => {
    const query = window.matchMedia(NARROW);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, () => window.matchMedia(NARROW).matches);
}

interface Props {
  pinnedId: string | null;
  onPin: (participantId: string | null) => void;
}

export function VideoStage({ pinnedId, onPin }: Props) {
  const isNarrow = useIsNarrow();
  const [toggled, setToggled] = useState<{ id: string } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const togglePin = (id: string) => {
    onPin(pinnedId === id ? null : id);
    setToggled({ id });
  };

  // Changing the layout rebuilds the tile, so the keyboard's place on its button has to be put back.
  useEffect(() => {
    if (toggled) stage.current?.querySelector<HTMLElement>(`[data-pin="${CSS.escape(toggled.id)}"]`)?.focus();
  }, [toggled]);

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  // A pinned person stays large even while somebody shares a screen: they may be the interpreter.
  const large = tracks.find((track) => track.source === Track.Source.Camera && track.participant.identity === pinnedId)
    ?? tracks.find((track) => track.source === Track.Source.ScreenShare);
  const tile = <Tile pinnedId={pinnedId} onTogglePin={togglePin} />;

  const isGrid = !large || tracks.length === 1;
  // LiveKit would spread people over pages here, and hide some of them behind dots.
  if (isGrid && isNarrow && tracks.length > 2) {
    return (
      <div ref={stage} className="grid h-full auto-rows-[minmax(7rem,1fr)] grid-cols-2 gap-2 overflow-y-auto p-2 short:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        <TrackLoop tracks={tracks}>{tile}</TrackLoop>
      </div>
    );
  }
  if (isGrid) {
    return <div ref={stage} className="h-full"><GridLayout tracks={tracks} className="h-full">{tile}</GridLayout></div>;
  }
  return (
    <div ref={stage} className="grid h-full min-h-0 gap-2 p-2 max-lg:not-short:grid-rows-[minmax(0,1fr)_7rem] lg:grid-cols-[minmax(0,1fr)_16rem]">
      <TrackRefContext.Provider value={large}>{tile}</TrackRefContext.Provider>
      <div className="flex min-h-0 gap-2 overflow-auto max-lg:short:hidden lg:flex-col [&>*]:aspect-video [&>*]:shrink-0">
        <TrackLoop tracks={tracks.filter((track) => track !== large)}>{tile}</TrackLoop>
      </div>
    </div>
  );
}
