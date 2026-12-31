'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { transcriptToText } from '@/shared/transcript-text';
import type { TranscriptLine } from '@/shared/types';

export function DownloadTranscript({ title, lines }: { title: string; lines: TranscriptLine[] }) {
  function download() {
    const url = URL.createObjectURL(new Blob([transcriptToText(lines)], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'transcript'}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return <Button variant="secondary" onClick={download}><Download aria-hidden />Download as text</Button>;
}
