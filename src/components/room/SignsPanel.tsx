'use client';

import type { HandSigns } from '@/client/captions/useHandSigns';
import type { RoomPreferences } from '@/client/room/preferences';
import { inputClass } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { cn } from '@/shared/cn';
import { HAND_SIGNS, MAX_PHRASE_LENGTH } from '@/shared/gestures';
import { SidePanel } from './SidePanel';

interface Props {
  signs: HandSigns;
  preferences: RoomPreferences;
  onChange: (preferences: RoomPreferences) => void;
  onClose: () => void;
}

export function SignsPanel({ signs, preferences, onChange, onClose }: Props) {
  return (
    <SidePanel title="Hand signs" onClose={onClose}>
      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        <Switch
          label="Recognise my hand signs"
          hint="Hold a sign to the camera for a second and everyone sees its phrase. Your video is analysed on this device."
          checked={preferences.handSigns}
          onChange={(handSigns) => onChange({ ...preferences, handSigns })}
        />
        <section>
          <h3 className="font-semibold">What your signs say</h3>
          <p className="text-sm text-muted">Write your own phrases. They stay in this browser.</p>
          <ul className="mt-3 space-y-2">
            {HAND_SIGNS.map((sign) => (
              <li
                key={sign.type}
                className={cn(
                  'flex items-center gap-3 rounded-lg border-2 border-transparent p-1',
                  signs.held === sign.type && 'border-accent',
                )}
              >
                <span aria-hidden className="w-10 shrink-0 text-center text-3xl">{sign.picture}</span>
                <input
                  aria-label={`${sign.name} says`}
                  className={inputClass}
                  maxLength={MAX_PHRASE_LENGTH}
                  placeholder={sign.phrase}
                  value={preferences.signPhrases[sign.type] ?? ''}
                  onChange={(event) => onChange({
                    ...preferences,
                    signPhrases: { ...preferences.signPhrases, [sign.type]: event.target.value },
                  })}
                />
              </li>
            ))}
          </ul>
        </section>
        <Switch
          label="Read other people’s signs aloud"
          hint="Use headphones, or your microphone will pick it up."
          checked={preferences.speakSigns}
          onChange={(speakSigns) => onChange({ ...preferences, speakSigns })}
        />
        <p className="text-sm text-muted">
          These are seven fixed handshapes, not sign language. For a signed conversation, book an interpreter and pin
          their video.
        </p>
      </div>
    </SidePanel>
  );
}
