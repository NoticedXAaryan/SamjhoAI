import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside
      aria-label={title}
      className="absolute inset-0 z-30 flex flex-col bg-raised sm:inset-y-0 sm:right-0 sm:left-auto sm:w-88 sm:border-l lg:static"
    >
      <div className="flex shrink-0 items-center justify-between border-b py-2 pr-2 pl-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <Button variant="quiet" size="sm" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X /></Button>
      </div>
      {children}
    </aside>
  );
}
