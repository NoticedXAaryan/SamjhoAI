'use client';

import { useEffect, useRef, useState } from 'react';
import { GridLayout, TrackLoop, TrackRefContext, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Tile } from './Tile';

export function VideoStage() {
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [toggled, setToggled] = useState<{ id: string } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const togglePin = (id: string) => {
    setPinnedId(pinnedId === id ? null : id);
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

  if (!large || tracks.length === 1) {
    return <div ref={stage} className="h-full"><GridLayout tracks={tracks} className="h-full">{tile}</GridLayout></div>;
  }
  return (
    <div ref={stage} className="grid h-full min-h-0 gap-2 p-2 max-lg:grid-rows-[minmax(0,1fr)_7rem] lg:grid-cols-[minmax(0,1fr)_16rem]">
      <TrackRefContext.Provider value={large}>{tile}</TrackRefContext.Provider>
      <div className="flex min-h-0 gap-2 overflow-auto lg:flex-col [&>*]:aspect-video [&>*]:shrink-0">
        <TrackLoop tracks={tracks.filter((track) => track !== large)}>{tile}</TrackLoop>
      </div>
    </div>
  );
}
