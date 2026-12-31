'use client';

import { useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { Button } from './Button';

export function CopyLinkButton({ roomName, variant = 'secondary' }: { roomName: string; variant?: 'secondary' | 'quiet' }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/meeting/${roomName}`);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2500);
  }

  return (
    <Button variant={variant} size="sm" onClick={() => void copy()}>
      {state === 'copied' ? <Check aria-hidden /> : <Link2 aria-hidden />}
      <span aria-live="polite">
        {state === 'copied' ? 'Link copied' : state === 'failed' ? 'Could not copy' : 'Copy link'}
      </span>
    </Button>
  );
}
