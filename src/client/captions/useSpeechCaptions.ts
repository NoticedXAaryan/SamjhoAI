'use client';

import { useEffect, useState } from 'react';
import { toSpeechLocale } from '@/shared/languages';
import { useCaptions } from './CaptionProvider';

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence?: number } }>;
}

interface SpeechRecognizer {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognizer;
    webkitSpeechRecognition?: new () => SpeechRecognizer;
  }
}

const INTERIM_INTERVAL_MS = 200;
/** Keeps a mid-phrase packet inside one network datagram, in any script. */
const INTERIM_MAX_CHARS = 240;
const MAX_RESTART_DELAY_MS = 10_000;

/** Errors that restarting cannot fix. */
const FATAL_ERRORS: Record<string, string> = {
  'not-allowed': 'Your browser blocked speech recognition, so your speech is not being captioned.',
  'service-not-allowed': 'Your browser blocked speech recognition, so your speech is not being captioned.',
  'audio-capture': 'No microphone was found, so your speech is not being captioned.',
  'language-not-supported': 'Your browser cannot caption this language. Choose another in Settings.',
};

const getRecognizer = () => window.SpeechRecognition ?? window.webkitSpeechRecognition;

/**
 * Turns this person's own speech into captions while `active`. The caller must
 * pass false whenever their microphone is off: the browser listens to the
 * device directly and does not know they are muted in the meeting.
 */
export function useSpeechCaptions(active: boolean, language: string) {
  const { publish } = useCaptions();
  const [error, setError] = useState('');

  useEffect(() => {
    const Recognizer = getRecognizer();
    if (!active || !Recognizer) return;

    const locale = toSpeechLocale(language);
    let stopped = false;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    let emptyRestarts = 0;
    let lineIds = new Map<number, string>();
    let lastInterimAt = 0;

    const recognizer = new Recognizer();
    recognizer.continuous = true;
    recognizer.interimResults = true;
    recognizer.lang = locale;

    recognizer.onresult = (event) => {
      emptyRestarts = 0;
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const { isFinal, 0: best } = event.results[index];
        const text = best.transcript.trim();
        if (!text) continue;
        // After muting, only finish the phrase that was already being spoken.
        if (stopped && !isFinal) continue;
        const now = Date.now();
        if (!isFinal && now - lastInterimAt < INTERIM_INTERVAL_MS) continue;
        if (!isFinal) lastInterimAt = now;

        const id = lineIds.get(index) ?? crypto.randomUUID();
        lineIds.set(index, id);
        publish({
          id,
          type: 'speech',
          content: isFinal ? text.slice(0, 5000) : text.slice(-INTERIM_MAX_CHARS),
          language: locale,
          confidence: best.confidence ?? 1,
          final: isFinal,
        });
      }
    };

    recognizer.onerror = ({ error: code = '' }) => {
      if (!FATAL_ERRORS[code]) return;
      stopped = true;
      setError(FATAL_ERRORS[code]);
    };

    // Browsers end a session after silence or a network blip; carry on, backing off if it keeps failing.
    recognizer.onend = () => {
      if (stopped) return;
      lineIds = new Map();
      const delay = Math.min(MAX_RESTART_DELAY_MS, 250 * 2 ** emptyRestarts);
      emptyRestarts += 1;
      restartTimer = setTimeout(() => recognizer.start(), delay);
    };

    recognizer.start();
    return () => {
      stopped = true;
      clearTimeout(restartTimer);
      recognizer.stop();
      setError('');
    };
  }, [active, language, publish]);

  if (!active) return '';
  return getRecognizer()
    ? error
    : 'This browser cannot caption your speech. Join from Chrome or Edge so others can read you.';
}
