'use client';

import { useState, type ReactNode } from 'react';
import { useLocalParticipant, useParticipants } from '@livekit/components-react';
import {
  Captions,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  ScrollText,
  Settings,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { cn } from '@/shared/cn';

export type Panel = 'people' | 'chat' | 'transcript' | 'signs' | 'settings';
type Device = 'microphone' | 'camera' | 'screen';

const deviceNames: Record<Device, string> = { microphone: 'Microphone', camera: 'Camera', screen: 'Screen sharing' };

interface Props {
  isHost: boolean;
  captionsOn: boolean;
  onCaptionsChange: (on: boolean) => void;
  panel: Panel | null;
  onPanelChange: (panel: Panel | null) => void;
  waitingCount: number;
  unreadMessages: number;
  onDeviceError: (message: string) => void;
  onLeave: () => void;
  onEnd: () => void;
  ending: boolean;
}

/** Phones and tablets cannot share their screen from a browser. */
const canShareScreen = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);

export function ControlBar(props: Props) {
  const { isHost, captionsOn, onCaptionsChange, panel, onPanelChange, waitingCount, unreadMessages, onDeviceError } = props;
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const [busy, setBusy] = useState<Device | null>(null);

  async function toggle(device: Device, change: () => Promise<unknown>) {
    setBusy(device);
    try {
      await change();
    } catch (error) {
      const denied = error instanceof Error && error.name === 'NotAllowedError';
      // Closing the screen picker is a choice, not a failure.
      if (!(denied && device === 'screen')) {
        onDeviceError(denied
          ? `${deviceNames[device]} is blocked. Allow it in your browser’s site settings.`
          : `${deviceNames[device]} could not start. Check that no other app is using it.`);
      }
    } finally {
      setBusy(null);
    }
  }

  const panelButton = (name: Panel, label: string, icon: ReactNode, badge = 0) => (
    <Control
      label={label}
      badge={badge}
      open={panel === name}
      expanded={panel === name}
      onClick={() => onPanelChange(panel === name ? null : name)}
    >
      {icon}
    </Control>
  );

  return (
    <footer className="grid shrink-0 grid-cols-5 items-center gap-1 border-t p-2 sm:grid-cols-6 lg:flex lg:justify-center short:flex short:justify-start short:overflow-x-auto">
      <Control
        label={isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        off={!isMicrophoneEnabled}
        disabled={busy === 'microphone'}
        onClick={() => void toggle('microphone', () => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled))}
      >
        {isMicrophoneEnabled ? <Mic /> : <MicOff />}
      </Control>
      <Control
        label={isCameraEnabled ? 'Stop video' : 'Start video'}
        off={!isCameraEnabled}
        disabled={busy === 'camera'}
        onClick={() => void toggle('camera', () => localParticipant.setCameraEnabled(!isCameraEnabled))}
      >
        {isCameraEnabled ? <Video /> : <VideoOff />}
      </Control>
      <Control label="Captions" on={captionsOn} pressed={captionsOn} onClick={() => onCaptionsChange(!captionsOn)}>
        <Captions />
      </Control>
      {panelButton('signs', 'Signs', <Hand />)}
      {canShareScreen && (
        <Control
          label={isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
          on={isScreenShareEnabled}
          disabled={busy === 'screen'}
          className="max-sm:hidden"
          onClick={() => void toggle('screen', () => localParticipant.setScreenShareEnabled(!isScreenShareEnabled))}
        >
          <MonitorUp />
        </Control>
      )}
      <Divider />
      {panelButton('transcript', 'Transcript', <ScrollText />)}
      {panelButton('chat', 'Chat', <MessageSquare />, unreadMessages)}
      {panelButton('people', `People (${participants.length})`, <Users />, waitingCount)}
      {panelButton('settings', 'Settings', <Settings />)}
      <Divider />
      <Button variant="stop" className="max-sm:col-span-2 max-sm:h-14 short:sticky short:right-0" onClick={props.onLeave}><PhoneOff aria-hidden />Leave</Button>
      {isHost && <EndForAll onEnd={props.onEnd} ending={props.ending} className="max-sm:hidden" />}
    </footer>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-10 border-l max-lg:hidden" />;
}

/** In the control bar, or on phones, where that is full, in the People panel. */
export function EndForAll({ onEnd, ending, className }: { onEnd: () => void; ending: boolean; className?: string }) {
  return (
    <ConfirmDialog
      title="End the meeting for everyone?"
      description="Everyone is disconnected and nobody can rejoin. You can read the transcript afterwards."
      confirmLabel="End meeting"
      onConfirm={onEnd}
    >
      <Button variant="secondary" disabled={ending} className={className}>{ending ? 'Ending…' : 'End for all'}</Button>
    </ConfirmDialog>
  );
}

/** Every control is labelled in text; an icon alone makes people guess. */
function Control({ label, children, onClick, on, open, off, pressed, expanded, disabled, badge = 0, className }: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  on?: boolean;
  open?: boolean;
  off?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  badge?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-expanded={expanded}
      className={cn(
        'relative flex min-h-14 shrink-0 lg:min-w-18 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs sm:px-2 sm:text-sm hover:bg-raised disabled:opacity-50 [&_svg]:size-6',
        on && 'bg-accent text-accent-ink hover:bg-accent',
        open && 'bg-raised ring-2 ring-accent ring-inset',
        off && 'text-danger',
        className,
      )}
    >
      {children}
      {label}
      {badge > 0 && (
        <span className="absolute top-1 right-3 min-w-5 rounded-full bg-notice px-1 text-center text-sm font-bold text-notice-ink">
          {badge}<span className="sr-only"> new</span>
        </span>
      )}
    </button>
  );
}
