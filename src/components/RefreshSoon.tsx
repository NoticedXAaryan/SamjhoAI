'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const REFRESH_AFTER_MS = [2_000, 6_000, 15_000];

/** Rerenders the page a few times, for data that is still arriving when it is first opened. */
export function RefreshSoon() {
  const router = useRouter();
  useEffect(() => {
    const timers = REFRESH_AFTER_MS.map((delay) => setTimeout(() => router.refresh(), delay));
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return null;
}
