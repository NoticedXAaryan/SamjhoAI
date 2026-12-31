'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createMeeting } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';

export function NewMeeting() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [later, setLater] = useState(false);
  const [startsAt, setStartsAt] = useState('');
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const start = later ? new Date(startsAt) : null;
    if (start && start.getTime() < Date.now()) {
      setMessage({ text: 'Choose a start time in the future.', failed: true });
      return;
    }
    setPending(true);
    setMessage(null);
    try {
      const roomName = await createMeeting({ title: title.trim(), startsAt: start?.toISOString(), waitingRoom });
      if (!start) {
        router.push(`/meeting/${roomName}`);
        return;
      }
      setTitle('');
      setStartsAt('');
      setMessage({ text: 'Scheduled. Copy its link below to invite people.', failed: false });
    } catch {
      setMessage({ text: 'The meeting could not be created. Try again.', failed: true });
    }
    setPending(false);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5 rounded-xl bg-raised p-5">
      <h2 className="text-2xl font-bold">New meeting</h2>
      <Field label="Title" placeholder="Untitled meeting" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} />
      <Switch label="Waiting room" hint="You let each person in." checked={waitingRoom} onChange={setWaitingRoom} />
      <Switch label="Schedule for later" checked={later} onChange={setLater} />
      {later && (
        <Field label="Starts" type="datetime-local" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? 'One moment…' : later ? 'Schedule meeting' : 'Start now'}
      </Button>
      {message && <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'text-danger' : undefined}>{message.text}</p>}
    </form>
  );
}
