'use client';

import { useState } from 'react';
import { deleteMeeting } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export function DeleteMeetingButton({ roomName, title }: { roomName: string; title: string }) {
  const [state, setState] = useState<'idle' | 'deleting' | 'failed'>('idle');

  async function remove() {
    setState('deleting');
    try {
      await deleteMeeting(roomName);
    } catch {
      setState('failed');
    }
  }

  return (
    <ConfirmDialog
      title={`Delete ${title}?`}
      description="The meeting and its transcript are deleted for good."
      confirmLabel="Delete meeting"
      onConfirm={() => void remove()}
    >
      <Button size="sm" variant="quiet" disabled={state === 'deleting'}>
        {state === 'deleting' ? 'Deleting…' : state === 'failed' ? 'Try deleting again' : 'Delete'}
        <span className="sr-only"> {title}</span>
      </Button>
    </ConfirmDialog>
  );
}
