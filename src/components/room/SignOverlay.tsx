'use client';

import { Check } from 'lucide-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { visibleSigns } from '@/client/captions/feed';
import { HOLD_MS } from '@/client/captions/hold-detector';
import { useNow } from '@/client/captions/useNow';
import type { HandSigns } from '@/client/captions/useHandSigns';
import { findSign, phraseFor, type SignPhrases } from '@/shared/gestures';

const chip = 'flex items-center gap-2 rounded-lg bg-night/90 px-3 py-2 text-lg font-semibold text-white';

const problems: Partial<Record<HandSigns['state'], string>> = {
  'no-camera': 'Turn your camera on to use hand signs.',
  loading: 'Loading hand signs…',
  failed: 'Hand signs could not start in this browser.',
};

/** Tells a signer what the camera sees, so they know how long to hold and when it was sent. */
export function OwnSign({ signs, phrases }: { signs: HandSigns; phrases: SignPhrases }) {
  const { state, held, sent } = signs;
  const sign = findSign(held ?? undefined);
  return (
    <div className="pointer-events-none absolute top-3 left-3 z-20">
      <div role="status">
        {problems[state] && <p className={chip}>{problems[state]}</p>}
        {sent && <p className={chip}><Check aria-hidden className="size-5" />Sent: {findSign(sent.type)?.picture} {sent.phrase}</p>}
      </div>
      {!sent && sign && (
        <div key={sign.type} className={`${chip} relative overflow-hidden`}>
          <span>{sign.picture} {phraseFor(sign, phrases)}</span>
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-1 origin-left bg-notice"
            style={{ animation: `hold ${HOLD_MS}ms linear` }}
          />
        </div>
      )}
    </div>
  );
}

/** Other people's signs, for anyone without the caption band. */
export function SignPopups({ ownId }: { ownId: string }) {
  const { lines } = useCaptions();
  const signs = visibleSigns(lines, useNow(lines.at(-1)?.receivedAt), ownId);
  return (
    <div role="status" aria-label="Hand signs" className="pointer-events-none absolute inset-x-0 bottom-12 z-20 flex flex-col items-center gap-2">
      {signs.map((line) => (
        <p key={line.id} lang={line.language} className={chip}>
          <span aria-hidden>{findSign(line.gestureType)?.picture}</span>
          {line.userName}: {line.content}
        </p>
      ))}
    </div>
  );
}
