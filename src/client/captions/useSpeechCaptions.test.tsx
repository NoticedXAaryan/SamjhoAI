import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const publish = vi.hoisted(() => vi.fn());
vi.mock('./CaptionProvider', () => ({ useCaptions: () => ({ publish }) }));

import { useSpeechCaptions } from './useSpeechCaptions';

class FakeRecognizer {
  static all: FakeRecognizer[] = [];
  lang = '';
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    FakeRecognizer.all.push(this);
  }
  say(text: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text, confidence: 0.9 } }] });
  }
}

describe('useSpeechCaptions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    publish.mockClear();
    FakeRecognizer.all = [];
    vi.stubGlobal('SpeechRecognition', FakeRecognizer);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not listen at all while inactive, such as when the person is muted', () => {
    renderHook(() => useSpeechCaptions(false, 'en'));
    expect(FakeRecognizer.all).toHaveLength(0);
  });

  it('updates one line as the phrase grows, in the chosen language', () => {
    renderHook(() => useSpeechCaptions(true, 'hi'));
    const [recognizer] = FakeRecognizer.all;
    recognizer.say('नम', false);
    recognizer.say('नमस्ते', true);
    const [interim, final] = publish.mock.calls.map(([line]) => line);
    expect(interim).toMatchObject({ content: 'नम', final: false, language: 'hi-IN' });
    expect(final).toMatchObject({ content: 'नमस्ते', final: true, id: interim.id });
  });

  it('stops when muted, and publishes nothing unfinished afterwards', () => {
    const { rerender } = renderHook(({ active }) => useSpeechCaptions(active, 'en'), { initialProps: { active: true } });
    const [recognizer] = FakeRecognizer.all;
    rerender({ active: false });
    expect(recognizer.stop).toHaveBeenCalled();
    recognizer.say('private', false);
    recognizer.onend?.();
    vi.advanceTimersByTime(60_000);
    expect(publish).not.toHaveBeenCalled();
    expect(recognizer.start).toHaveBeenCalledTimes(1);
  });

  it('carries on after the browser ends a session', () => {
    renderHook(() => useSpeechCaptions(true, 'en'));
    const [recognizer] = FakeRecognizer.all;
    recognizer.onend?.();
    vi.advanceTimersByTime(300);
    expect(recognizer.start).toHaveBeenCalledTimes(2);
  });

  it('reports blocked permission once instead of retrying forever', () => {
    const { result } = renderHook(() => useSpeechCaptions(true, 'en'));
    const [recognizer] = FakeRecognizer.all;
    act(() => recognizer.onerror?.({ error: 'not-allowed' }));
    recognizer.onend?.();
    vi.advanceTimersByTime(60_000);
    expect(result.current).toContain('blocked');
    expect(recognizer.start).toHaveBeenCalledTimes(1);
  });

  it('says so when the browser has no speech recognition', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    const { result } = renderHook(() => useSpeechCaptions(true, 'en'));
    expect(result.current).toContain('Chrome or Edge');
  });
});
