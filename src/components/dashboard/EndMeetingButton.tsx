'use client';

import { useState } from 'react';
import { endMeeting } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

export function EndMeetingButton({ roomName, title, started }: { roomName: string; title: string; started: boolean }) {
  const [state, setState] = useState<'idle' | 'ending' | 'failed'>('idle');
  const verb = started ? 'End' : 'Cancel';

  async function end() {
    setState('ending');
    try {
      await endMeeting(roomName);
    } catch {
      setState('failed');
    }
  }

  return (
    <ConfirmDialog
      title={`${verb} “${title}”?`}
      description="Its link stops working, and anyone in the meeting is disconnected."
      confirmLabel={`${verb} meeting`}
      onConfirm={() => void end()}
    >
      <Button size="sm" variant="quiet" disabled={state === 'ending'}>
        {state === 'failed' ? 'Failed, try again' : verb}
        <span className="sr-only"> {title}</span>
      </Button>
    </ConfirmDialog>
  );
}
