'use client';

import { useState } from 'react';
import { WordNetwork } from '@/client/signs/word-network';

/** Nobody can guess which 250 words it knows. */
export function WordList() {
  const [words, setWords] = useState<string[]>([]);
  return (
    <details
      className="rounded-lg border px-3"
      onToggle={() => void WordNetwork.asl().then((network) => setWords([...network.words].sort((a, b) => a.localeCompare(b))))}
    >
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Words it knows</summary>
      <p className="text-sm">{words.join(', ')}</p>
      <p className="py-3 text-sm text-muted">
        Learned from PopSign, <a className="underline" href="/licenses/asl-words.txt" target="_blank">recordings of Deaf signers</a>.
        It makes mistakes, and reads words, not sentences.
      </p>
    </details>
  );
}
