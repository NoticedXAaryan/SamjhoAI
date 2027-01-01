'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import type { LocalTrack } from 'livekit-client';
import { useCaptions } from '@/client/captions/CaptionProvider';
import type { RoomPreferences } from '@/client/room/preferences';
import { phraseFor } from '@/shared/gestures';
import { toSpeechLocale } from '@/shared/languages';
import { Alphabet } from './alphabet';
import type { Reading } from './hands';
import { SignEngine } from './sign-engine';
import { SignReader, type Seen } from './sign-reader';
import { Speller } from './speller';
import { useTaughtSigns } from './taught-store';

/** Fast enough to follow moving hands. */
const READ_EVERY_MS = 50;
/** Rest between readings however slow they are, which leaves the computer time for the call itself. */
const SHORTEST_PAUSE_MS = 12;
const SENT_SHOWN_MS = 2_000;
/** One picture can fail for no lasting reason. This many in a row mean that the engine has to be started again. */
const MOST_FAILURES = 5;
/** After a lesson the hand is still up. It has to be lowered for this long before signs are sent. */
const LOWERED_MS = 300;
/** Some people always have a hand in view. */
const LONGEST_LOWERING_MS = 5_000;

export interface SignLabel {
  id: string;
  phrase: string;
  /** Signs that were taught have no picture. */
  picture?: string;
}

export interface HandSigns {
  state: 'off' | 'no-camera' | 'loading' | 'ready' | 'failed';
  /** The sign being held now, sent once it has been held long enough. `done` once it has been. */
  held: (SignLabel & { done: boolean }) | null;
  /** What was just sent, for a moment. */
  sent: SignLabel | null;
  /** What has been spelled and not sent yet. */
  draft: string;
  undoLetter: () => void;
  camera: LocalTrack | undefined;
  /** Calls back with everything the camera sees, until the returned function is called. */
  watch: (onReading: (reading: Reading) => void) => () => void;
  /** While teaching, nothing is sent to the room. */
  setTeaching: (teaching: boolean) => void;
  /** Starts again after `failed`. */
  retry: () => void;
}

/** Sends a caption when the local camera sees a sign. */
export function useHandSigns(
  { handSigns: enabled, spelling, language, signPhrases: phrases }: Pick<RoomPreferences, 'handSigns' | 'spelling' | 'language' | 'signPhrases'>,
): HandSigns {
  const { publish } = useCaptions();
  const { cameraTrack, isCameraEnabled } = useLocalParticipant();
  const camera = cameraTrack?.track as LocalTrack | undefined;
  const taught = useTaughtSigns();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [held, setHeld] = useState<HandSigns['held']>(null);
  const [sent, setSent] = useState<SignLabel | null>(null);
  const [draft, setDraft] = useState('');
  const active = enabled && isCameraEnabled && Boolean(camera);

  const watchers = useRef(new Set<(reading: Reading) => void>());
  const teaching = useRef(false);
  const speller = useRef(new Speller());
  // Changing a phrase must not restart the engine.
  const latest = useRef({ language, phrases, taught, spelling });
  useEffect(() => {
    latest.current = { language, phrases, taught, spelling };
  }, [language, phrases, spelling, taught]);

  useEffect(() => {
    if (!active || !camera) return;
    const { current: words } = speller;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    camera.attach(video);

    let reader = new SignReader();
    const everything = new AbortController();
    let hasRestarted = false;
    let lowering: { since: number; lastHand: number } | null = null;
    let alphabet: Alphabet | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sentTimer: ReturnType<typeof setTimeout> | undefined;

    const label = (seen: Seen): SignLabel => seen.kind === 'taught'
      ? { id: seen.sign.id, phrase: seen.sign.phrase }
      : { id: seen.sign.type, phrase: phraseFor(seen.sign, latest.current.phrases), picture: seen.sign.picture };

    const announce = (sign: SignLabel) => {
      setSent(sign);
      clearTimeout(sentTimer);
      sentTimer = setTimeout(() => setSent(null), SENT_SHOWN_MS);
    };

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
      announce(sign);
    };

    let wordId = crypto.randomUUID();
    let shownDraft = '';
    const spell = (reading: Reading) => {
      if (!alphabet) return;
      const now = words.update(alphabet.read(reading)?.letter ?? null, reading.hands.length > 0, reading.time);
      const content = now.finished ?? now.draft.trim();
      if (content && (now.finished || content !== shownDraft)) {
        // Readers see a word grow as it is spelled, as they would see it being signed.
        publish({
          id: wordId,
          type: 'gesture',
          content,
          gestureType: 'spelled',
          language: toSpeechLocale(latest.current.language),
          confidence: 1,
          final: Boolean(now.finished),
        });
      }
      shownDraft = now.finished ? '' : content;
      setDraft(now.draft);
      if (!now.finished) return;
      wordId = crypto.randomUUID();
      announce({ id: 'spelled', phrase: now.finished });
    };

    /** Whether the hand that took part in a lesson is still up. */
    const isLowering = ({ time, hands }: Reading) => {
      if (!lowering) return false;
      if (hands.length > 0) lowering.lastHand = time;
      if (time - lowering.lastHand >= LOWERED_MS || time - lowering.since >= LONGEST_LOWERING_MS) lowering = null;
      return lowering !== null;
    };

    const handle = (reading: Reading) => {
      watchers.current.forEach((onReading) => onReading(reading));
      if (teaching.current) lowering = { since: reading.time, lastHand: reading.time };
      else if (isLowering(reading)) return;
      if (teaching.current || latest.current.spelling) {
        reader = new SignReader();
        setHeld(null);
        if (!teaching.current) spell(reading);
        return;
      }
      if (shownDraft) {
        words.clear();
        shownDraft = '';
        setDraft('');
      }
      const result = reader.update(reading, latest.current.taught);
      const now = result.held && { ...label(result.held), done: result.done };
      setHeld((shown) => (shown?.id === now?.id && shown?.done === now?.done ? shown : now));
      if (result.sent) send(result.sent, reading.guess?.score ?? 1);
    };

    const fail = (error: unknown) => {
      if (everything.signal.aborted) return;
      everything.abort();
      console.error('Hand signs stopped:', error);
      setHeld(null);
      setState('failed');
    };

    const start = async () => {
      const current = new AbortController();
      const signal = AbortSignal.any([everything.signal, current.signal]);
      const [engine, letters] = await Promise.all([SignEngine.start(signal), Alphabet.asl()]);
      signal.throwIfAborted();
      alphabet = letters;
      setState('ready');

      let failures = 0;
      const run = async () => {
        const started = performance.now();
        try {
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
            const reading = await engine.read(video);
            if (signal.aborted) return;
            handle(reading);
            failures = 0;
          }
        } catch (error) {
          if (signal.aborted) return;
          if (++failures >= MOST_FAILURES) {
            current.abort();
            if (hasRestarted) return fail(error);
            hasRestarted = true;
            setHeld(null);
            setState('loading');
            return void start().catch(fail);
          }
        }
        const pause = Math.max(SHORTEST_PAUSE_MS, READ_EVERY_MS - (performance.now() - started));
        timer = setTimeout(() => void run(), pause);
      };
      void run();
    };
    start().catch(fail);

    return () => {
      everything.abort();
      clearTimeout(timer);
      clearTimeout(sentTimer);
      camera.detach(video);
      setState('loading');
      setHeld(null);
      setSent(null);
      setDraft('');
      words.clear();
    };
  }, [active, attempt, camera, publish]);

  const watch = useCallback((onReading: (reading: Reading) => void) => {
    const { current } = watchers;
    current.add(onReading);
    return () => {
      current.delete(onReading);
    };
  }, []);
  const undoLetter = useCallback(() => speller.current.undo(), []);
  const setTeaching = useCallback((value: boolean) => {
    teaching.current = value;
  }, []);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  const shown = !enabled ? 'off' : !active ? 'no-camera' : state;
  return { state: shown, held, sent, draft, undoLetter, camera, watch, setTeaching, retry };
}
