'use client';

import { GridLayout, ParticipantTile, TrackLoop, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';

export function VideoStage() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  const screens = tracks.filter((track) => track.source === Track.Source.ScreenShare);
  const cameras = tracks.filter((track) => track.source === Track.Source.Camera);

  if (screens.length === 0) {
    return (
      <GridLayout tracks={cameras} className="h-full">
        <ParticipantTile />
      </GridLayout>
    );
  }
  return (
    <div className="grid h-full min-h-0 gap-2 p-2 max-lg:grid-rows-[minmax(0,1fr)_7rem] lg:grid-cols-[minmax(0,1fr)_16rem]">
      <ParticipantTile trackRef={screens[0]} className="min-h-0" />
      <div className="flex min-h-0 gap-2 overflow-auto lg:flex-col [&>*]:aspect-video [&>*]:shrink-0">
        <TrackLoop tracks={[...screens.slice(1), ...cameras]}>
          <ParticipantTile />
        </TrackLoop>
      </div>
    </div>
  );
}
