'use client';

import { useSyncExternalStore } from 'react';

const formats = {
  time: { hour: 'numeric', minute: '2-digit' },
  dateTime: { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const subscribe = () => () => {};

/** A time in the reader's own time zone, which the server does not know. */
export function LocalTime({ value, format }: { value: number; format: keyof typeof formats }) {
  const text = useSyncExternalStore(
    subscribe,
    () => {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, formats[format]);
    },
    () => '',
  );
  // Chat times come from the sender, who can send anything.
  const date = new Date(value);
  return <time dateTime={Number.isNaN(date.getTime()) ? undefined : date.toISOString()}>{text}</time>;
}
