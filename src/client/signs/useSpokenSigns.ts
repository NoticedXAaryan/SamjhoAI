'use client';

import { useEffect, useRef } from 'react';
import { useCaptions } from '@/client/captions/CaptionProvider';

/** Reads other people's signs aloud, for anyone who is listening rather than watching. */
export function useSpokenSigns(enabled: boolean, ownId: string) {
  const { lines } = useCaptions();
  const spokenUntil = useRef(0);

  useEffect(() => {
    // Only signs made from now on.
    if (enabled) spokenUntil.current = Date.now();
    return () => window.speechSynthesis?.cancel();
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !window.speechSynthesis) return;
    for (const line of lines) {
      if (line.type !== 'gesture' || line.userId === ownId || line.receivedAt <= spokenUntil.current) continue;
      spokenUntil.current = line.receivedAt;
      const utterance = new SpeechSynthesisUtterance(`${line.userName}: ${line.content}`);
      utterance.lang = line.language;
      window.speechSynthesis.speak(utterance);
    }
  }, [enabled, lines, ownId]);
}
