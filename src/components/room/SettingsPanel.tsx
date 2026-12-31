'use client';

import { useId, type ReactNode } from 'react';
import { useMediaDeviceSelect } from '@livekit/components-react';
import type { RoomPreferences } from '@/client/room/preferences';
import { inputClass } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { handSignVocabulary } from '@/shared/gestures';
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

        <Section title="Signing">
          <Switch
            label="Recognise hand signs"
            hint={`Hold one of seven signs to the camera to send it as a caption: ${handSignVocabulary().join(', ')}. This is not sign-language interpretation. Video is analysed on your device.`}
            checked={preferences.handSigns}
            onChange={update('handSigns')}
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

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value as T)} className={inputClass}>
        {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </div>
  );
}
