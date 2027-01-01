'use client';

import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { importSigns, removeSign, renameSign, useTaughtSigns, writeSigns } from '@/client/signs/taught-store';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/Field';
import { FormMessage, type Message } from '@/components/ui/FormMessage';
import { cn } from '@/shared/cn';
import { MAX_PHRASE_LENGTH } from '@/shared/gestures';

function download(text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = 'my-signs.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
}

/** Signs this person has taught, which they can share as a file. */
export function TaughtSigns({ heldId }: { heldId: string | undefined }) {
  const signs = useTaughtSigns();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Message | null>(null);

  async function load(chosen: File | undefined) {
    if (!chosen) return;
    const added = importSigns(await chosen.text());
    setMessage(added === null
      ? { text: 'Those signs could not be added. Choose a file that was saved from here.', failed: true }
      : { text: added === 1 ? 'Added 1 sign.' : `Added ${added} signs.`, failed: false });
  }

  return (
    <div className="space-y-3">
      {signs.length > 0 && (
        <ul className="space-y-2">
          {signs.map((sign) => (
            <li key={sign.id} className={cn('flex items-center gap-1 rounded-lg border-2 border-transparent p-1', heldId === sign.id && 'border-accent')}>
              <input
                aria-label={`Phrase for ${sign.phrase}`}
                className={inputClass}
                maxLength={MAX_PHRASE_LENGTH}
                defaultValue={sign.phrase}
                onBlur={({ target }) => {
                  const phrase = target.value.trim();
                  if (phrase) renameSign(sign.id, phrase);
                  else target.value = sign.phrase;
                }}
              />
              <Button variant="quiet" className="px-3" aria-label={`Forget ${sign.phrase}`} title="Forget" onClick={() => removeSign(sign.id)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>Add from a file</Button>
        {signs.length > 0 && <Button size="sm" variant="secondary" onClick={() => download(writeSigns(signs))}>Save to a file</Button>}
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        aria-label="File of signs"
        hidden
        onChange={(event) => {
          void load(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <FormMessage message={message} />
    </div>
  );
}
