'use client';

import { useEffect, useRef } from 'react';
import { Hand } from 'lucide-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { visibleLines } from '@/client/captions/feed';
import { useNow } from '@/client/captions/useNow';
import type { RoomPreferences } from '@/client/room/preferences';
import { cn } from '@/shared/cn';
import { speakerColor } from '@/shared/speaker-color';

const sizeClass = { md: 'text-2xl', lg: 'text-3xl', xl: 'text-4xl' } as const;
/** Whole lines, so that the top one is never cut through. */
const heightClass = {
  md: 'h-[calc(4lh+0.75rem)] max-sm:h-[calc(6lh+0.75rem)]',
  lg: 'h-[calc(4lh+0.75rem)] max-sm:h-[calc(5lh+0.75rem)]',
  xl: 'h-[calc(4lh+0.75rem)] max-sm:h-[calc(5lh+0.75rem)]',
} as const;

/**
 * Captions get their own band next to the video, never on top of it: covering a
 * face or hands would hide exactly what a lip-reader or signer is watching.
 */
export function CaptionBand({ size }: { size: RoomPreferences['captionSize'] }) {
  const { lines, speakers } = useCaptions();
  const visible = visibleLines(lines, useNow(lines.at(-1)?.receivedAt));

  const scroller = useRef<HTMLElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines, size]);

  return (
    <section
      ref={scroller}
      tabIndex={0}
      aria-label="Live captions"
      className={cn('flex shrink-0 flex-col overflow-y-auto px-4 py-3 leading-snug short:h-auto short:max-h-[35dvh]', heightClass[size], sizeClass[size])}
    >
      <div className="mx-auto mt-auto w-full max-w-4xl space-y-1">
        {visible.length === 0 && <p className="text-lg text-muted">Captions appear here when someone speaks.</p>}
        {visible.map((line) => (
          <p key={`${line.userId}:${line.id}`} lang={line.language}>
            <span className="font-bold max-sm:sticky max-sm:-top-3 max-sm:block max-sm:bg-bg" style={{ color: speakerColor(speakers, line.userId) }}>{line.userName}: </span>
            {line.type === 'gesture' && <Hand aria-label="Hand sign" className="mr-1 inline size-[1em]" />}
            {line.content}
          </p>
        ))}
      </div>
    </section>
  );
}
