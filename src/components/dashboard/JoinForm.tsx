'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { parseRoomLink } from '@/shared/room-link';

export function JoinForm() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const roomName = parseRoomLink(value);
    setInvalid(!roomName);
    if (roomName) router.push(`/meeting/${roomName}`);
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-xl border p-5">
      <h2 className="text-2xl font-bold">Join a meeting</h2>
      <Field label="Link or code" placeholder="kd7m-x3qp-t9wz" required value={value} onChange={(event) => setValue(event.target.value)} />
      {invalid && <p role="alert" className="text-danger">That is not a meeting link or code. Paste the whole link you were sent.</p>}
      <Button type="submit" variant="secondary" className="w-full">Join</Button>
    </form>
  );
}
