import { Hand } from 'lucide-react';
import type { TranscriptLine } from '@/shared/types';
import { addSpeaker, speakerColor } from '@/shared/speaker-color';
import { LocalTime } from './LocalTime';

const SAME_TURN_MS = 60_000;

/** Joins consecutive lines from one speaker into a single turn. */
export function groupTurns<T extends TranscriptLine>(lines: T[]): T[][] {
  const turns: T[][] = [];
  for (const line of lines) {
    const last = turns.at(-1)?.at(-1);
    if (last && last.userId === line.userId && line.timestamp - last.timestamp < SAME_TURN_MS) turns.at(-1)!.push(line);
    else turns.push([line]);
  }
  return turns;
}

interface Props {
  lines: TranscriptLine[];
  /** Ids in the order people first spoke. Taken from the lines when they are the whole meeting. */
  speakers?: string[];
}

export function TranscriptLines({ lines, speakers }: Props) {
  const order = speakers ?? lines.reduce<string[]>((ids, line) => addSpeaker(ids, line.userId), []);
  return (
    <ol className="space-y-4">
      {groupTurns(lines).map((turn, index) => (
        <li key={index}>
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-bold" style={{ color: speakerColor(order, turn[0].userId) }}>{turn[0].userName}</span>
            <span className="shrink-0 text-sm whitespace-nowrap text-muted"><LocalTime value={turn[0].timestamp} format="time" /></span>
          </p>
          {turn.map((line, lineIndex) => (
            <p key={lineIndex} lang={line.language}>
              {line.type === 'gesture' && <Hand aria-label="Hand sign" className="mr-1 inline size-[1em]" />}
              {line.content}
            </p>
          ))}
        </li>
      ))}
    </ol>
  );
}
