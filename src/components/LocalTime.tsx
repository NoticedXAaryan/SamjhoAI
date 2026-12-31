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
    () => new Date(value).toLocaleString(undefined, formats[format]),
    () => '',
  );
  return <time dateTime={new Date(value).toISOString()}>{text}</time>;
}
