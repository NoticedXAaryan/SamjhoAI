'use client';

import { useState, type ReactNode } from 'react';
import { useLocalParticipant, useParticipants } from '@livekit/components-react';
import {
  Captions,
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

export type Panel = 'people' | 'chat' | 'transcript' | 'settings';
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
      on={panel === name}
      expanded={panel === name}
      onClick={() => onPanelChange(panel === name ? null : name)}
    >
      {icon}
    </Control>
  );

  return (
    <footer className="flex shrink-0 items-center gap-1 overflow-x-auto border-t p-2 sm:justify-center">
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
      <Control
        label={isScreenShareEnabled ? 'Stop sharing' : 'Share screen'}
        on={isScreenShareEnabled}
        disabled={busy === 'screen'}
        onClick={() => void toggle('screen', () => localParticipant.setScreenShareEnabled(!isScreenShareEnabled))}
      >
        <MonitorUp />
      </Control>
      <span aria-hidden className="mx-1 h-10 border-l" />
      {panelButton('transcript', 'Transcript', <ScrollText />)}
      {panelButton('chat', 'Chat', <MessageSquare />, unreadMessages)}
      {panelButton('people', `People (${participants.length})`, <Users />, waitingCount)}
      {panelButton('settings', 'Settings', <Settings />)}
      <span aria-hidden className="mx-1 h-10 border-l" />
      <Button variant="stop" onClick={props.onLeave}><PhoneOff aria-hidden />Leave</Button>
      {isHost && (
        <ConfirmDialog
          title="End the meeting for everyone?"
          description="Everyone is disconnected and nobody can rejoin. You can read the transcript afterwards."
          confirmLabel="End meeting"
          onConfirm={props.onEnd}
        >
          <Button variant="secondary" disabled={props.ending}>{props.ending ? 'Ending…' : 'End for all'}</Button>
        </ConfirmDialog>
      )}
    </footer>
  );
}

/** Every control is labelled in text; an icon alone makes people guess. */
function Control({ label, children, onClick, on, off, pressed, expanded, disabled, badge = 0 }: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  on?: boolean;
  off?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-expanded={expanded}
      className={cn(
        'relative flex min-h-14 min-w-18 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 text-sm hover:bg-raised disabled:opacity-50 [&_svg]:size-6',
        on && 'bg-accent text-accent-ink hover:bg-accent',
        off && 'text-danger',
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
