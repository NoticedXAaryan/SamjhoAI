'use client';

import { useParticipants } from '@livekit/components-react';
import type { Participant } from 'livekit-client';
import { MicOff, VideoOff } from 'lucide-react';
import type { HostControls } from '@/client/room/useHostControls';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/Switch';
import type { ParticipantRole, WaitingPerson } from '@/shared/types';
import { EndForAll } from './ControlBar';
import { SidePanel } from './SidePanel';

function roleLabel(participant: Participant) {
  let role: Partial<ParticipantRole> = {};
  try {
    role = JSON.parse(participant.metadata || '{}') as Partial<ParticipantRole>;
  } catch {
    // Unreadable metadata: show no role rather than a wrong one.
  }
  return [participant.isLocal && 'You', role.isHost && 'Host', role.isGuest && 'Guest'].filter(Boolean).join(', ');
}

export function KnockActions({ person, host }: { person: WaitingPerson; host: HostControls }) {
  return (
    <span className="flex shrink-0 gap-2">
      <Button size="sm" onClick={() => void host.act({ action: 'admit', ...person })}>
        Admit<span className="sr-only"> {person.displayName}</span>
      </Button>
      <Button size="sm" variant="secondary" onClick={() => void host.act({ action: 'deny', participantId: person.participantId })}>
        Deny<span className="sr-only"> {person.displayName}</span>
      </Button>
    </span>
  );
}

interface Props {
  host: HostControls;
  onClose: () => void;
  onEnd: () => void;
  ending: boolean;
  pinnedId: string | null;
  onPin: (participantId: string | null) => void;
}

export function PeoplePanel({ host, onClose, onEnd, ending, pinnedId, onPin }: Props) {
  const participants = useParticipants();
  const { lobby, act, error } = host;

  return (
    <SidePanel title="People" onClose={onClose}>
      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        {lobby && (
          <div className="space-y-4">
            <Switch
              label="Waiting room"
              hint="You let each person in."
              checked={lobby.waitingRoom}
              onChange={(waitingRoom) => void act({ action: 'settings', waitingRoom })}
            />
            <Switch
              label="Lock meeting"
              hint="Nobody new can join."
              checked={lobby.locked}
              onChange={(locked) => void act({ action: 'settings', locked })}
            />
            <EndForAll onEnd={onEnd} ending={ending} className="w-full sm:hidden" />
            {error && <p role="alert" className="text-danger">{error}</p>}
          </div>
        )}

        {lobby && lobby.waiting.length > 0 && (
          <section>
            <h3 className="mb-2 font-bold">Waiting ({lobby.waiting.length})</h3>
            <ul className="space-y-3">
              {lobby.waiting.map((person) => (
                <li key={person.participantId} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{person.displayName}</span>
                  <KnockActions person={person} host={host} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-2 font-bold">In the meeting ({participants.length})</h3>
          <ul className="space-y-3">
            {participants.map((participant) => {
              const name = participant.name || 'Participant';
              const pinned = pinnedId === participant.identity;
              return (
                <li key={participant.identity} className="space-y-2 border-t pt-3">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{name}</span>
                      <span className="block text-sm text-muted">{roleLabel(participant)}</span>
                    </span>
                    {!participant.isCameraEnabled && <VideoOff aria-label="Camera off" className="size-5 text-muted" />}
                    {!participant.isMicrophoneEnabled && <MicOff aria-label="Muted" className="size-5 text-muted" />}
                  </div>
                  {!participant.isLocal && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" aria-pressed={pinned} onClick={() => onPin(pinned ? null : participant.identity)}>
                        {pinned ? 'Unpin' : 'Pin'}<span className="sr-only"> {name} from this list</span>
                      </Button>
                      {lobby && participant.isMicrophoneEnabled && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void act({ action: 'mute', participantId: participant.identity })}
                        >
                          Mute<span className="sr-only"> {name}</span>
                        </Button>
                      )}
                      {lobby && (
                        <ConfirmDialog
                          title={`Remove ${name}?`}
                          description="They leave now and cannot come back to this meeting with the same browser or account."
                          confirmLabel="Remove"
                          onConfirm={() => void act({ action: 'remove', participantId: participant.identity })}
                        >
                          <Button size="sm" variant="secondary">Remove<span className="sr-only"> {name}</span></Button>
                        </ConfirmDialog>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </SidePanel>
  );
}
