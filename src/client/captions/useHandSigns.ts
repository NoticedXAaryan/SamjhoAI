'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import { findSign, phraseFor, type HandSignType, type SignPhrases } from '@/shared/gestures';
import { toSpeechLocale } from '@/shared/languages';
import { useCaptions } from './CaptionProvider';
import { HoldDetector } from './hold-detector';
import { SignEngine } from './sign-engine';

/** Rest between readings, which leaves the computer time for the call itself. */
const PAUSE_MS = 80;
const SENT_SHOWN_MS = 2_000;

export interface HandSigns {
  state: 'off' | 'no-camera' | 'loading' | 'ready' | 'failed';
  /** The sign being made now, sent once it has been held. */
  held: HandSignType | null;
  /** What was just sent, for a moment. */
  sent: { type: HandSignType; phrase: string } | null;
}

/** Sends a caption when the local camera sees a held sign. */
export function useHandSigns(enabled: boolean, language: string, phrases: SignPhrases): HandSigns {
  const { publish } = useCaptions();
  const { cameraTrack, isCameraEnabled } = useLocalParticipant();
  const track = cameraTrack?.track;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [held, setHeld] = useState<HandSignType | null>(null);
  const [sent, setSent] = useState<HandSigns['sent']>(null);
  const active = enabled && isCameraEnabled && Boolean(track);

  // Editing a phrase must not restart the engine.
  const words = useRef({ language, phrases });
  useEffect(() => {
    words.current = { language, phrases };
  }, [language, phrases]);

  useEffect(() => {
    if (!active || !track) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    track.attach(video);

    const detector = new HoldDetector();
    let engine: SignEngine | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sentTimer: ReturnType<typeof setTimeout> | undefined;

    const send = (type: HandSignType, confidence: number) => {
      const sign = findSign(type)!;
      const phrase = phraseFor(sign, words.current.phrases);
      publish({
        id: crypto.randomUUID(),
        type: 'gesture',
        content: phrase,
        gestureType: type,
        // The usual phrases are English, whatever this person speaks.
        language: phrase === sign.phrase ? 'en-US' : toSpeechLocale(words.current.language),
        confidence,
        final: true,
      });
      setSent({ type, phrase });
      clearTimeout(sentTimer);
      sentTimer = setTimeout(() => setSent(null), SENT_SHOWN_MS);
    };

    const watch = async (running: SignEngine) => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const reading = await running.read(video);
        if (stopped) return;
        const result = detector.update(reading?.sign.type ?? null, performance.now());
        setHeld(result.held as HandSignType | null);
        if (result.send) send(result.held as HandSignType, reading?.score ?? 1);
      }
      timer = setTimeout(() => void watch(running).catch(fail), PAUSE_MS);
    };
    const fail = (error: unknown) => {
      console.error('Hand signs stopped:', error);
      if (!stopped) setState('failed');
    };

    SignEngine.start().then((started) => {
      if (stopped) return started.close();
      engine = started;
      setState('ready');
      return watch(started);
    }).catch(fail);

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(sentTimer);
      engine?.close();
      track.detach(video);
      setState('loading');
      setHeld(null);
      setSent(null);
    };
  }, [active, publish, track]);

  if (!enabled) return { state: 'off', held: null, sent: null };
  if (!active) return { state: 'no-camera', held: null, sent: null };
  return { state, held, sent };
}
