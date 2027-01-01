'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { visibleSigns } from '@/client/captions/feed';
import { useNow } from '@/client/captions/useNow';
import type { SignMode } from '@/client/room/preferences';
import { HOLD_MS } from '@/client/signs/hold-detector';
import type { HandSigns } from '@/client/signs/useHandSigns';
import { Button } from '@/components/ui/Button';
import { findSign } from '@/shared/gestures';

/** Signs have a row of their own, like captions: over the video they would cover a face or hands. */
function Bar({ children }: { children: ReactNode }) {
  return <div className="flex min-h-14 shrink-0 items-center justify-center gap-3 border-t px-4 py-1.5">{children}</div>;
}

const messages: Partial<Record<HandSigns['state'], string>> = {
  'no-camera': 'Turn your camera on to use hand signs.',
  loading: 'Loading hand signs…',
  failed: 'Hand signs stopped working.',
};

export const signModes: { mode: SignMode; label: string; hint: string; ready: string }[] = [
  { mode: 'signs', label: 'My signs', hint: 'The ready-made signs below, and any you teach.', ready: 'Hand signs are on.' },
  {
    mode: 'words',
    label: 'ASL words',
    hint: '250 everyday words. Lower your hands after each one, and leave them down to send.',
    ready: 'Sign a word, then lower your hands.',
  },
  {
    mode: 'letters',
    label: 'ASL letters',
    hint: 'Hold each letter until it appears, then lower your hand to send.',
    ready: 'Spell with one hand. Lower it to send.',
  },
];

interface OwnProps {
  signs: HandSigns;
  mode: SignMode;
  onModeChange: (mode: SignMode) => void;
}

/** Tells a signer what the camera sees, so they know how long to hold and when it was sent. */
export function OwnSigns({ signs, mode, onModeChange }: OwnProps) {
  const { state, held, sent, draft, choices, unclear } = signs;
  const message = messages[state] ?? signModes.find((option) => option.mode === mode)!.ready;
  const isIdle = !sent && !held && !draft && choices.length === 0;
  return (
    <Bar>
      <div className="min-w-0 flex-1 text-lg">
        <div role="status">
          {sent && (
            <p className="flex items-center gap-2 font-semibold">
              <Check aria-hidden className="size-5 shrink-0" />
              <span className="min-w-0 truncate">Sent: {sent.picture} {sent.phrase}</span>
            </p>
          )}
          {!sent && choices.length > 0 && <p className="leading-tight">{choices.length > 1 ? 'Which word was it?' : 'Was it this?'}</p>}
          {isIdle && <p className="text-base leading-tight text-muted">{unclear ? 'That one was not clear. Sign it again, or spell it.' : message}</p>}
        </div>
        {!sent && draft && (
          // The end of a long message is the part being spelled.
          <p className="flex justify-end overflow-hidden font-semibold whitespace-nowrap [direction:ltr]">
            <span className="mr-auto">{mode === 'letters' ? 'Spelling' : 'Signed'}: {draft}</span>
          </p>
        )}
        {!sent && !draft && held && (
          <p key={held.id} className="relative w-fit max-w-full overflow-hidden rounded-lg bg-raised px-3 py-1.5 font-semibold">
            <span className="block truncate">{held.picture} {held.phrase}</span>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-1 origin-left bg-accent"
              // Full once it has been sent, for as long as the hand stays up.
              style={held.done ? undefined : { animation: `hold ${HOLD_MS}ms linear` }}
            />
          </p>
        )}
      </div>
      {choices.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {choices.map((word) => <Button key={word} size="sm" onClick={() => signs.choose(word)}>{word}</Button>)}
        </div>
      )}
      {draft && choices.length === 0 && (
        <Button size="sm" variant="secondary" onClick={signs.undo}>{mode === 'letters' ? 'Undo letter' : 'Undo word'}</Button>
      )}
      {state === 'failed'
        ? <Button size="sm" variant="secondary" onClick={signs.retry}>Try again</Button>
        : choices.length === 0 && (
          <select
            aria-label="Read my hands as"
            className="min-h-11 shrink-0 rounded-lg border bg-bg px-2 font-semibold lg:min-h-9"
            value={mode}
            onChange={(event) => onModeChange(event.target.value as SignMode)}
          >
            {signModes.map((option) => <option key={option.mode} value={option.mode}>{option.label}</option>)}
          </select>
        )}
    </Bar>
  );
}

/** Other people's signs, for anyone without the caption band. */
export function OtherSigns({ ownId }: { ownId: string }) {
  const { lines } = useCaptions();
  const now = useNow(lines.at(-1)?.receivedAt);
  // Once somebody has signed the row stays, so the video does not change size with every sign.
  if (!lines.some((line) => line.type === 'gesture' && line.userId !== ownId)) return null;
  const line = visibleSigns(lines, now, ownId).at(-1);
  return (
    <Bar>
      <div role="status" aria-label="Hand signs" className="min-w-0 text-lg font-semibold">
        {line && (
          <p lang={line.language} className="truncate">
            <span aria-hidden>{findSign(line.gestureType)?.picture} </span>
            {line.userName}: {line.content}
          </p>
        )}
      </div>
    </Bar>
  );
}
