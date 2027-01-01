'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current ??= document.activeElement;
    heading.current?.focus();
    return () => {
      // Focus is lost only if it was in here. Opening another panel has already moved it.
      if (document.activeElement === document.body && opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  return (
    <aside
      aria-label={title}
      onKeyDown={(event) => {
        // A dialog opened from here also reports its keys here, and closes itself.
        const isOwn = event.currentTarget.contains(event.target as Node);
        if (event.key === 'Escape' && isOwn && !event.nativeEvent.isComposing) onClose();
      }}
      className="absolute inset-0 z-30 flex flex-col bg-raised sm:static sm:w-80 sm:shrink-0 sm:border-l lg:w-88"
    >
      <div className="flex shrink-0 items-center justify-between border-b py-2 pr-2 pl-4">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">{title}</h2>
        <Button variant="quiet" size="sm" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X /></Button>
      </div>
      {children}
    </aside>
  );
}
