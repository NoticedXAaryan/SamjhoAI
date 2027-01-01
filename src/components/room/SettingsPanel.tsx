'use client';

import type { ReactNode } from 'react';
import { useMediaDeviceSelect } from '@livekit/components-react';
import type { RoomPreferences } from '@/client/room/preferences';
import { Choice } from '@/components/ui/Choice';
import { Switch } from '@/components/ui/Switch';
import { ThemeChoice } from '@/components/ui/ThemeControls';
import { SPEECH_LANGUAGES } from '@/shared/languages';
import { DeviceSelect } from './DeviceSelect';
import { SidePanel } from './SidePanel';

interface Props {
  preferences: RoomPreferences;
  onChange: (preferences: RoomPreferences) => void;
  onDeviceError: (message: string) => void;
  onClose: () => void;
}

export function SettingsPanel({ preferences, onChange, onDeviceError, onClose }: Props) {
  const update = <K extends keyof RoomPreferences>(key: K) => (value: RoomPreferences[K]) =>
    onChange({ ...preferences, [key]: value });

  return (
    <SidePanel title="Settings" onClose={onClose}>
      <div className="flex-1 space-y-8 overflow-y-auto p-4">
        <Section title="Reading">
          <Switch
            label="Captions"
            hint="Everyone’s speech is captioned while this is on. They are told who needs it."
            checked={preferences.readCaptions}
            onChange={update('readCaptions')}
          />
          <Choice
            label="Caption size"
            value={preferences.captionSize}
            options={[['md', 'Large'], ['lg', 'Larger'], ['xl', 'Largest']]}
            onChange={update('captionSize')}
          />
          <Choice
            label="Caption position"
            value={preferences.captionPosition}
            options={[['bottom', 'Below the video'], ['top', 'Above the video']]}
            onChange={update('captionPosition')}
          />
          <ThemeChoice />
          <Switch label="High contrast" checked={preferences.highContrast} onChange={update('highContrast')} />
        </Section>

        <Section title="Speaking">
          <Switch
            label="Caption my speech"
            hint="Used only while someone needs captions and your microphone is on. Your browser’s speech service processes the audio."
            checked={preferences.captionMySpeech}
            onChange={update('captionMySpeech')}
          />
          <Choice
            label="Language I speak"
            value={preferences.language}
            options={SPEECH_LANGUAGES.map(({ code, label }) => [code, label])}
            onChange={update('language')}
          />
        </Section>

        <Section title="Devices">
          <ActiveDevice kind="audioinput" label="Microphone" onError={onDeviceError} />
          <ActiveDevice kind="videoinput" label="Camera" onError={onDeviceError} />
        </Section>
      </div>
    </SidePanel>
  );
}

function ActiveDevice({ kind, label, onError }: { kind: MediaDeviceKind; label: string; onError: (message: string) => void }) {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });
  return (
    <DeviceSelect
      label={label}
      value={activeDeviceId || 'default'}
      devices={devices}
      onChange={(deviceId) => {
        setActiveMediaDevice(deviceId).catch(() => onError(`Could not switch ${label.toLowerCase()}. It may be in use by another app.`));
      }}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="border-b pb-1 text-muted">{title}</h3>
      {children}
    </section>
  );
}
