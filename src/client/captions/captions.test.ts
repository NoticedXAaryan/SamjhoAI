import type { Room } from 'livekit-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptionPacket, IdentifiedLine } from '@/shared/types';
import { addToFeed, visibleLines, type FeedLine } from './feed';
import { HOLD_MS, HoldDetector } from './hold-detector';
import { TranscriptQueue, type SaveResult } from './transcript-queue';
import { parseCaption, parseCaptionNeed, sendCaption } from './transport';

const caption = (overrides: Partial<CaptionPacket> = {}): CaptionPacket => ({
  id: '2da2b9a2-6fc8-4ff0-958d-ab8e0c1454e3',
  userId: 'user-1',
  userName: 'Asha',
  type: 'speech',
  content: 'Hello',
  language: 'en-US',
  confidence: 0.9,
  timestamp: 1_700_000_000_000,
  final: true,
  ...overrides,
});
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

describe('caption transport', () => {
  it('sends finished lines reliably and mid-phrase updates without retransmission', async () => {
    const publishData = vi.fn().mockResolvedValue(undefined);
    const room = { localParticipant: { publishData } } as unknown as Room;
    await sendCaption(room, caption());
    await sendCaption(room, caption({ final: false }));
    expect(publishData.mock.calls.map(([, options]) => options.reliable)).toEqual([true, false]);
    expect(parseCaption(publishData.mock.calls[0][0])).toEqual(caption());
  });

  it('ignores malformed packets', () => {
    expect(parseCaption(new TextEncoder().encode('{bad'))).toBeNull();
    expect(parseCaption(bytes({ ...caption(), confidence: 4 }))).toBeNull();
    expect(parseCaptionNeed(bytes({ needed: true }))).toBe(true);
    for (const value of [null, {}, { needed: 'yes' }]) expect(parseCaptionNeed(bytes(value))).toBe(false);
  });
});

describe('caption feed', () => {
  it('grows a phrase in place, and ignores a late update once it is finished', () => {
    let lines: FeedLine[] = [];
    lines = addToFeed(lines, caption({ content: 'Hel', final: false }), 1);
    lines = addToFeed(lines, caption({ content: 'Hello', final: true }), 2);
    lines = addToFeed(lines, caption({ content: 'Hell', final: false }), 3);
    expect(lines.map((line) => line.content)).toEqual(['Hello']);
  });

  it('does not let one participant overwrite another’s line by reusing its id', () => {
    let lines = addToFeed([], caption({ content: 'Mine' }), 1);
    lines = addToFeed(lines, caption({ userId: 'user-2', content: 'Not yours' }), 2);
    expect(lines.map((line) => line.content)).toEqual(['Mine', 'Not yours']);
  });

  it('shows the three latest lines, oldest first, then lets them expire', () => {
    const lines = ['a', 'b', 'c', 'd'].reduce<FeedLine[]>(
      (feed, id, index) => addToFeed(feed, caption({ id, content: id }), index),
      [],
    );
    expect(visibleLines(lines, 10).map((line) => line.content)).toEqual(['b', 'c', 'd']);
    expect(visibleLines(lines, 60_000)).toEqual([]);
  });
});

describe('HoldDetector', () => {
  /** Feeds what the camera saw, one reading every `step` ms, and returns when signs were sent. */
  function watch(step: number, seen: (time: number) => string | null, until = 6_000) {
    const detector = new HoldDetector();
    const sent: number[] = [];
    for (let time = 0; time <= until; time += step) if (detector.update(seen(time), time).send) sent.push(time);
    return sent;
  }

  it('sends a held sign once, after the same time at any speed', () => {
    expect(watch(10, () => 'yes')).toEqual([HOLD_MS]);
    expect(watch(200, () => 'yes')).toEqual([HOLD_MS]);
  });

  it('sends it again only after the hand has been lowered', () => {
    expect(watch(100, (time) => (time >= 2_000 && time < 3_000 ? null : 'yes'))).toHaveLength(2);
  });

  it('forgives a moment of lost recognition', () => {
    expect(watch(100, (time) => (time === 400 ? null : 'yes'))).toEqual([HOLD_MS]);
  });

  it('sends nothing for hands that keep moving', () => {
    expect(watch(100, (time) => ['yes', 'no', null][Math.floor(time / 400) % 3])).toEqual([]);
  });
});

describe('TranscriptQueue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const line = (id: string) => ({ ...caption(), id }) as IdentifiedLine;
  function setup(...results: SaveResult[]) {
    const save = vi.fn(async (_lines: IdentifiedLine[]) => results.shift() ?? 'saved');
    const onStatus = vi.fn();
    const batches = () => save.mock.calls.map(([lines]) => lines.map(({ id }) => id));
    return { queue: new TranscriptQueue(save, onStatus), onStatus, batches };
  }

  it('groups lines into one request', async () => {
    const { queue, batches } = setup();
    queue.add(line('a'));
    queue.add(line('b'));
    expect(batches()).toEqual([]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(batches()).toEqual([['a', 'b']]);
  });

  it('keeps lines through a failure, in order, until they are saved', async () => {
    const { queue, onStatus, batches } = setup('retry');
    queue.add(line('a'));
    await queue.flush();
    expect(onStatus).toHaveBeenLastCalledWith('delayed');
    queue.add(line('b'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(batches()).toEqual([['a'], ['a', 'b']]);
    expect(onStatus).toHaveBeenLastCalledWith('ok');
  });

  it('retries when the network itself fails', async () => {
    const save = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue('saved');
    const queue = new TranscriptQueue(save, vi.fn());
    queue.add(line('a'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('gives up on refused lines and says so', async () => {
    const { queue, onStatus, batches } = setup('refused');
    queue.add(line('a'));
    await queue.flush();
    await queue.flush();
    expect(batches()).toEqual([['a']]);
    expect(onStatus).toHaveBeenLastCalledWith('failed');
  });

  it('empties a long queue on flush, in batches the server accepts', async () => {
    const { queue, batches } = setup();
    for (let index = 0; index < 90; index++) queue.add(line(String(index)));
    await queue.flush();
    expect(batches().map((batch) => batch.length)).toEqual([40, 40, 10]);
  });
});
