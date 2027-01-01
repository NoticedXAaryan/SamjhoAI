import { useEffect, useState } from 'react';

/** The time, updated every second and never earlier than `atLeast`, for lines that fade with age. */
export function useNow(atLeast = 0) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(now, atLeast);
}
