'use client';

import {
  ConnectionQualityIndicator,
  isTrackReference,
  ParticipantTile,
  TrackMutedIndicator,
  useTrackRefContext,
  VideoTrack,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Pin, PinOff } from 'lucide-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { initials } from '@/shared/initials';
import { speakerColor } from '@/shared/speaker-color';

interface Props {
  pinnedId: string | null;
  onTogglePin: (participantId: string) => void;
}

/** One person's camera, or the screen they are sharing. */
export function Tile({ pinnedId, onTogglePin }: Props) {
  const trackRef = useTrackRefContext();
  const { participant, source } = trackRef;
  const { speakers } = useCaptions();
  const name = participant.name || 'Participant';
  const isScreen = source === Track.Source.ScreenShare;
  const pinned = pinnedId === participant.identity;

  return (
    <ParticipantTile className="group min-h-0">
      {isTrackReference(trackRef) && <VideoTrack trackRef={trackRef} />}
      <div className="lk-participant-placeholder">
        <span aria-hidden className="grid size-24 place-content-center rounded-full bg-accent text-3xl font-bold text-accent-ink">
          {initials(name)}
        </span>
      </div>
      <div className="lk-participant-metadata">
        <div className="lk-participant-metadata-item gap-1">
          {!isScreen && (
            <TrackMutedIndicator trackRef={{ participant, source: Track.Source.Microphone }} show="muted" />
          )}
          <span className="on-video lk-participant-name" style={{ color: speakerColor(speakers, participant.identity) }}>{isScreen ? `${name}’s screen` : name}</span>
        </div>
        <ConnectionQualityIndicator className="lk-participant-metadata-item" />
      </div>
      {!isScreen && (
        <button
          type="button"
          aria-pressed={pinned}
          aria-label={`Pin ${name}`}
          title={pinned ? 'Unpin' : 'Pin: keep this person large'}
          data-pin={participant.identity}
          onClick={() => onTogglePin(participant.identity)}
          className="absolute top-2 right-2 grid size-10 place-content-center rounded-lg bg-night/85 text-white opacity-70 group-hover:opacity-100 focus-visible:opacity-100"
        >
          {pinned ? <PinOff aria-hidden className="size-5" /> : <Pin aria-hidden className="size-5" />}
        </button>
      )}
    </ParticipantTile>
  );
}
