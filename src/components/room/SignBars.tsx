'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { visibleSigns } from '@/client/captions/feed';
import { useNow } from '@/client/captions/useNow';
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

interface OwnProps {
  signs: HandSigns;
  spelling: boolean;
  onSpellingChange: (spelling: boolean) => void;
}

/** Tells a signer what the camera sees, so they know how long to hold and when it was sent. */
export function OwnSigns({ signs, spelling, onSpellingChange }: OwnProps) {
  const { state, held, sent, draft } = signs;
  const message = messages[state] ?? (spelling ? 'Spell with one hand. Lower it to send.' : 'Hand signs are on.');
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
          {!sent && !held && !draft && <p className="truncate text-base text-muted">{message}</p>}
        </div>
        {!sent && draft && (
          // The end of a long message is the part being spelled.
          <p className="flex justify-end overflow-hidden font-semibold whitespace-nowrap [direction:ltr]">
            <span className="mr-auto">Spelling: {draft}</span>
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
      {draft && <Button size="sm" variant="secondary" onClick={signs.undoLetter}>Undo letter</Button>}
      {state === 'failed'
        ? <Button size="sm" variant="secondary" onClick={signs.retry}>Try again</Button>
        : (
          <Button size="sm" variant="secondary" onClick={() => onSpellingChange(!spelling)}>
            {spelling ? 'Use signs' : 'Spell words'}
          </Button>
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
