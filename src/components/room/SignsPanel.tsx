'use client';

import type { HandSigns } from '@/client/signs/useHandSigns';
import type { RoomPreferences } from '@/client/room/preferences';
import { inputClass } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { cn } from '@/shared/cn';
import { HAND_SIGNS, MAX_PHRASE_LENGTH } from '@/shared/gestures';
import { SidePanel } from './SidePanel';
import { signModes } from './SignBars';
import { TaughtSigns } from './TaughtSigns';
import { TeachSign } from './TeachSign';
import { WordList } from './WordList';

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
          hint="Sign to the camera and everyone sees the phrase. Your video is analysed on this device."
          checked={preferences.handSigns}
          onChange={(handSigns) => onChange({ ...preferences, handSigns })}
        />
        <fieldset>
          <legend className="font-semibold">Read my hands as</legend>
          {signModes.map(({ mode, label, hint }) => (
            <label key={mode} className="mt-2 flex min-h-11 items-start gap-3">
              <input
                type="radio"
                name="sign-mode"
                className="mt-1 size-5 shrink-0 accent-accent"
                checked={preferences.signMode === mode}
                onChange={() => onChange({ ...preferences, signMode: mode, handSigns: true })}
              />
              <span>{label}<span className="block text-sm text-muted">{hint}</span></span>
            </label>
          ))}
        </fieldset>
        {preferences.signMode === 'words' && <WordList />}
        <section className="space-y-3">
          <h3 className="border-b pb-1 text-muted">Your own signs</h3>
          <TeachSign signs={signs} />
          <TaughtSigns heldId={signs.held?.id} />
        </section>
        <section>
          <h3 className="border-b pb-1 text-muted">Ready to use</h3>
          <p className="mt-3 text-sm text-muted">Hold one for a second. Write your own phrases if you like.</p>
          <ul className="mt-3 space-y-2">
            {HAND_SIGNS.map((sign) => (
              <li
                key={sign.type}
                className={cn(
                  'flex items-center gap-3 rounded-lg border-2 border-transparent p-1',
                  signs.held?.id === sign.type && 'border-accent',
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
          Samjho recognises one sign at a time from your hands alone. It does not read your face or body, and it does not
          translate sentences. For a signed conversation, book an interpreter and pin their video. Signs you teach stay in
          this browser. Only the positions of your fingers are kept, never video.
        </p>
      </div>
    </SidePanel>
  );
}
