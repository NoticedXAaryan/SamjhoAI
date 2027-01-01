'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { useChat } from '@livekit/components-react';
import { useCaptions } from '@/client/captions/CaptionProvider';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/Field';
import { LocalTime } from '@/components/LocalTime';
import { speakerColor } from '@/shared/speaker-color';
import { SidePanel } from './SidePanel';

export function ChatPanel({ chat, onClose }: { chat: ReturnType<typeof useChat>; onClose: () => void }) {
  const { chatMessages, send, isSending } = chat;
  const { speakers } = useCaptions();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [chatMessages.length]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    setError('');
    try {
      await send(message);
      setDraft('');
    } catch {
      setError('Your message was not sent. Check your connection and try again.');
    }
  }

  return (
    <SidePanel title="Chat" onClose={onClose}>
      <div role="log" aria-label="Messages" className="flex-1 space-y-4 overflow-y-auto p-4">
        {chatMessages.length === 0 && (
          <p className="text-muted">Messages are only seen by people in the meeting now, and are not saved.</p>
        )}
        {chatMessages.map((message) => (
          <div key={message.id}>
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-bold" style={{ color: speakerColor(speakers, message.from?.identity ?? '') }}>
                {message.from?.name || 'Participant'}
              </span>
              <span className="shrink-0 text-sm whitespace-nowrap text-muted"><LocalTime value={message.timestamp} format="time" /></span>
            </p>
            <p className="break-words whitespace-pre-wrap">{message.message}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={(event) => void submit(event)} className="shrink-0 space-y-2 border-t p-3">
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="flex gap-2">
          <input
            aria-label="Message"
            placeholder="Write a message"
            className={inputClass}
            value={draft}
            maxLength={2000}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button type="submit" disabled={isSending || !draft.trim()}>Send</Button>
        </div>
      </form>
    </SidePanel>
  );
}
