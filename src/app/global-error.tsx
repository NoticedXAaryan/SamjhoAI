'use client';

import './globals.css';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-content-center px-6">
        <div className="max-w-lg space-y-4">
          <h1 className="text-3xl font-bold">Something broke on our side</h1>
          <p>Your meetings and transcripts are not affected.</p>
          <button type="button" onClick={reset} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-accent-ink">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
