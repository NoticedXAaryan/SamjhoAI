'use client';

import { useEffect, useRef } from 'react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { TranscriptLines } from '@/components/TranscriptLines';
import { SidePanel } from './SidePanel';

const NEAR_BOTTOM_PX = 80;

/** Everything said since this person joined, for when you looked away. */
export function TranscriptPanel({ onClose }: { onClose: () => void }) {
  const { lines, speakers } = useCaptions();
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    // Keep up with the conversation, unless they have scrolled back to read.
    if (following.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines]);

  return (
    <SidePanel title="Transcript" onClose={onClose}>
      <div
        ref={scroller}
        role="log"
        aria-label="Live transcript"
        tabIndex={0}
        className="flex-1 overflow-y-auto p-4"
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
          following.current = scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM_PX;
        }}
      >
        {lines.length === 0
          ? <p className="text-muted">Nothing has been captioned since you joined. Turn on captions to start.</p>
          : <TranscriptLines lines={lines} speakers={speakers} />}
      </div>
    </SidePanel>
  );
}
