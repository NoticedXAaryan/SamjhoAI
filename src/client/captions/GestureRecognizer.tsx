'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import type { GestureRecognizer as Recognizer } from '@mediapipe/tasks-vision';
import { phraseForGesture } from '@/shared/gestures';
import { toSpeechLocale } from '@/shared/languages';
import { useCaptions } from './CaptionProvider';
import { HoldDetector } from './hold-detector';

const WASM_PATH = '/mediapipe';
const MODEL_PATH = '/mediapipe/gesture_recognizer.task';

async function loadRecognizer(): Promise<Recognizer> {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
  const create = (delegate: 'GPU' | 'CPU') => vision.GestureRecognizer.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numHands: 1,
  });
  return create('GPU').catch(() => create('CPU'));
}

/** Recognises a fixed set of hand signs from the local camera, entirely on this device. */
export function GestureRecognizer({ enabled, language }: { enabled: boolean; language: string }) {
  const { publish } = useCaptions();
  const { cameraTrack, isCameraEnabled } = useLocalParticipant();
  const track = cameraTrack?.track;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [held, setHeld] = useState<string | null>(null);
  const active = enabled && isCameraEnabled && Boolean(track);

  useEffect(() => {
    const video = videoRef.current;
    if (!active || !track || !video) return;
    track.attach(video);
    const detector = new HoldDetector();
    let recognizer: Recognizer | null = null;
    let frame = 0;
    let cancelled = false;

    const readFrame = () => {
      frame = requestAnimationFrame(readFrame);
      if (!recognizer || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      const best = recognizer.recognizeForVideo(video, performance.now()).gestures[0]?.[0];
      const phrase = phraseForGesture(best?.categoryName, best?.score ?? 0);
      const { held: sign, send } = detector.update(phrase?.content ?? null, Date.now());
      setHeld(sign);
      if (send && phrase) {
        publish({
          id: crypto.randomUUID(),
          type: 'gesture',
          content: phrase.content,
          gestureType: phrase.gestureType,
          language: toSpeechLocale(language),
          confidence: phrase.confidence,
          final: true,
        });
      }
    };

    loadRecognizer().then(
      (loaded) => {
        if (cancelled) return loaded.close();
        recognizer = loaded;
        setState('ready');
        readFrame();
      },
      () => {
        if (!cancelled) setState('failed');
      },
    );

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      recognizer?.close();
      track.detach(video);
      setState('loading');
      setHeld(null);
    };
  }, [active, language, publish, track]);

  if (!enabled) return null;
  const message = !active
    ? 'Turn your camera on to use hand signs.'
    : state === 'loading'
      ? 'Loading hand signs…'
      : state === 'failed'
        ? 'Hand signs could not start in this browser.'
        : held && `Hand sign: ${held}`;

  return (
    <>
      <video ref={videoRef} muted playsInline autoPlay aria-hidden className="pointer-events-none absolute size-px opacity-0" />
      {message && (
        <p role="status" className="pointer-events-none absolute top-3 left-3 z-20 rounded-md bg-night/90 px-3 py-2">{message}</p>
      )}
    </>
  );
}
