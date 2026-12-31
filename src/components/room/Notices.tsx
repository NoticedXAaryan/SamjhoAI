'use client';

import type { ReactNode } from 'react';
import { useConnectionState } from '@livekit/components-react';
import { ConnectionState } from 'livekit-client';
import { useCaptions } from '@/client/captions/CaptionProvider';
import type { HostControls } from '@/client/room/useHostControls';
import { Button } from '@/components/ui/Button';
import { KnockActions } from './PeoplePanel';

interface Props {
  host: HostControls;
  onShowWaiting: () => void;
  /** This person's speech is being turned into captions right now. */
  captioningSpeech: boolean;
  onStopCaptioning: () => void;
  speechError: string;
  problem: string;
  onDismissProblem: () => void;
}

/** One place, in a fixed order, for everything the room needs to tell somebody. */
export function Notices(props: Props) {
  const { host, onShowWaiting, captioningSpeech, onStopCaptioning, speechError, problem, onDismissProblem } = props;
  const connection = useConnectionState();
  const { neededBy, saveStatus } = useCaptions();
  const waiting = host.lobby?.waiting ?? [];

  return (
    <div className="shrink-0">
      {connection !== ConnectionState.Connected && (
        <Notice>{connection === ConnectionState.Connecting ? 'Connecting…' : 'Connection lost. Reconnecting…'}</Notice>
      )}
      {waiting.length > 0 && (
        <Notice
          action={waiting.length === 1
            ? <KnockActions person={waiting[0]} host={host} />
            : <Button size="sm" onClick={onShowWaiting}>See who</Button>}
        >
          {waiting.length === 1 ? `${waiting[0].displayName} wants to join.` : `${waiting.length} people want to join.`}
        </Notice>
      )}
      {(problem || host.error) && (
        <Notice alert action={<Button size="sm" variant="secondary" onClick={onDismissProblem}>Dismiss</Button>}>
          {problem || host.error}
        </Notice>
      )}
      {speechError && <Notice alert>{speechError}</Notice>}
      {saveStatus === 'delayed' && <Notice>Captions are live, but the transcript is not saving. Still trying.</Notice>}
      {saveStatus === 'failed' && <Notice alert>Some of your lines could not be saved to the transcript.</Notice>}
      {captioningSpeech && neededBy.length > 0 && (
        <Notice action={<Button size="sm" variant="secondary" onClick={onStopCaptioning}>Stop captioning me</Button>}>
          Your speech is being captioned for {new Intl.ListFormat('en').format(neededBy)}.
        </Notice>
      )}
    </div>
  );
}

function Notice({ children, action, alert }: { children: ReactNode; action?: ReactNode; alert?: boolean }) {
  return (
    <div className="flex min-h-11 items-center justify-center gap-4 border-b bg-raised px-4 py-1.5">
      <p role={alert ? 'alert' : 'status'}>{children}</p>
      {action}
    </div>
  );
}
