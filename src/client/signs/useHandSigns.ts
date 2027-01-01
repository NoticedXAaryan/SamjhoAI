'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import type { LocalTrack } from 'livekit-client';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { phraseFor, type SignPhrases } from '@/shared/gestures';
import { toSpeechLocale } from '@/shared/languages';
import type { Reading } from './hands';
import { SignEngine } from './sign-engine';
import { SignReader, type Seen } from './sign-reader';
import { useTaughtSigns } from './taught-store';

/** Fast enough to follow moving hands. */
const READ_EVERY_MS = 50;
/** Rest between readings however slow they are, which leaves the computer time for the call itself. */
const SHORTEST_PAUSE_MS = 12;
const SENT_SHOWN_MS = 2_000;

export interface SignLabel {
  id: string;
  phrase: string;
  /** Signs that were taught have no picture. */
  picture?: string;
}

export interface HandSigns {
  state: 'off' | 'no-camera' | 'loading' | 'ready' | 'failed';
  /** The sign being held now, sent once it has been held long enough. */
  held: SignLabel | null;
  /** What was just sent, for a moment. */
  sent: SignLabel | null;
  camera: LocalTrack | undefined;
  /** Calls back with everything the camera sees, until the returned function is called. */
  watch: (onReading: (reading: Reading) => void) => () => void;
  /** While teaching, nothing is sent to the room. */
  setTeaching: (teaching: boolean) => void;
}

/** Sends a caption when the local camera sees a sign. */
export function useHandSigns(enabled: boolean, language: string, phrases: SignPhrases): HandSigns {
  const { publish } = useCaptions();
  const { cameraTrack, isCameraEnabled } = useLocalParticipant();
  const camera = cameraTrack?.track as LocalTrack | undefined;
  const taught = useTaughtSigns();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [held, setHeld] = useState<SignLabel | null>(null);
  const [sent, setSent] = useState<SignLabel | null>(null);
  const active = enabled && isCameraEnabled && Boolean(camera);

  const watchers = useRef(new Set<(reading: Reading) => void>());
  const teaching = useRef(false);
  // Changing a phrase must not restart the engine.
  const latest = useRef({ language, phrases, taught });
  useEffect(() => {
    latest.current = { language, phrases, taught };
  }, [language, phrases, taught]);

  useEffect(() => {
    if (!active || !camera) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    camera.attach(video);

    let reader = new SignReader();
    let engine: SignEngine | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sentTimer: ReturnType<typeof setTimeout> | undefined;

    const label = (seen: Seen): SignLabel => seen.kind === 'taught'
      ? { id: seen.sign.id, phrase: seen.sign.phrase }
      : { id: seen.sign.type, phrase: phraseFor(seen.sign, latest.current.phrases), picture: seen.sign.picture };

    const send = (seen: Seen, confidence: number) => {
      const sign = label(seen);
      const isUsualPhrase = seen.kind === 'built-in' && sign.phrase === seen.sign.phrase;
      publish({
        id: crypto.randomUUID(),
        type: 'gesture',
        content: sign.phrase,
        gestureType: seen.kind === 'taught' ? 'taught' : seen.sign.type,
        // The usual phrases are English, whatever this person speaks.
        language: isUsualPhrase ? 'en-US' : toSpeechLocale(latest.current.language),
        confidence,
        final: true,
      });
      setSent(sign);
      clearTimeout(sentTimer);
      sentTimer = setTimeout(() => setSent(null), SENT_SHOWN_MS);
    };

    const handle = (reading: Reading) => {
      watchers.current.forEach((onReading) => onReading(reading));
      if (teaching.current) {
        reader = new SignReader();
        setHeld(null);
        return;
      }
      const result = reader.update(reading, latest.current.taught);
      setHeld((shown) => (shown?.id === (result.held && label(result.held).id) ? shown : result.held && label(result.held)));
      if (result.sent) send(result.sent, reading.guess?.score ?? 1);
    };

    const run = async (running: SignEngine) => {
      const started = performance.now();
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        const reading = await running.read(video);
        if (stopped) return;
        handle(reading);
      }
      const pause = Math.max(SHORTEST_PAUSE_MS, READ_EVERY_MS - (performance.now() - started));
      timer = setTimeout(() => void run(running).catch(fail), pause);
    };
    const fail = (error: unknown) => {
      if (stopped) return;
      console.error('Hand signs stopped:', error);
      setHeld(null);
      setState('failed');
    };

    SignEngine.start().then((started) => {
      if (stopped) return started.close();
      engine = started;
      setState('ready');
      return run(started);
    }).catch(fail);

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(sentTimer);
      engine?.close();
      camera.detach(video);
      setState('loading');
      setHeld(null);
      setSent(null);
    };
  }, [active, camera, publish]);

  const watch = useCallback((onReading: (reading: Reading) => void) => {
    const { current } = watchers;
    current.add(onReading);
    return () => {
      current.delete(onReading);
    };
  }, []);
  const setTeaching = useCallback((value: boolean) => {
    teaching.current = value;
  }, []);

  const shown = !enabled ? 'off' : !active ? 'no-camera' : state;
  return { state: shown, held, sent, camera, watch, setTeaching };
}
