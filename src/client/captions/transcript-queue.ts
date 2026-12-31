import type { IdentifiedLine } from '@/shared/types';

const FLUSH_EVERY_MS = 4_000;
const MAX_RETRY_MS = 30_000;
const MAX_BATCH = 40;
const MAX_QUEUED = 1_000;

export type SaveResult = 'saved' | 'retry' | 'refused';
/** `delayed`: still trying. `failed`: some lines will never be saved. */
export type SaveStatus = 'ok' | 'delayed' | 'failed';

/**
 * Holds finished lines until the server confirms them. Lines keep their id
 * across retries, so the server can ignore one it already has.
 */
export class TranscriptQueue {
  private lines: IdentifiedLine[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  private failures = 0;

  constructor(
    private readonly save: (lines: IdentifiedLine[]) => Promise<SaveResult>,
    private readonly onStatus: (status: SaveStatus) => void,
  ) {}

  add(line: IdentifiedLine) {
    this.lines.push(line);
    if (this.lines.length > MAX_QUEUED) {
      this.lines.shift();
      this.onStatus('failed');
    }
    this.schedule(FLUSH_EVERY_MS);
  }

  /** Sends everything now. Resolves when the queue is empty or a save has failed. */
  async flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.inFlight;
    while (this.lines.length) {
      const failuresBefore = this.failures;
      this.inFlight = this.sendBatch();
      await this.inFlight;
      this.inFlight = null;
      if (this.failures > failuresBefore) return;
    }
  }

  private async sendBatch() {
    const batch = this.lines.slice(0, MAX_BATCH);
    const result = await this.save(batch).catch((): SaveResult => 'retry');
    if (result === 'retry') {
      this.failures += 1;
      this.onStatus('delayed');
      this.schedule(Math.min(MAX_RETRY_MS, FLUSH_EVERY_MS * 2 ** this.failures));
      return;
    }
    this.failures = 0;
    const sent = new Set(batch);
    this.lines = this.lines.filter((line) => !sent.has(line));
    this.onStatus(result === 'saved' ? 'ok' : 'failed');
  }

  private schedule(delay: number) {
    this.timer ??= setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delay);
  }
}
