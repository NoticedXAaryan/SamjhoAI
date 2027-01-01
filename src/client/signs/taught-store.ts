import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { MAX_PHRASE_LENGTH } from '@/shared/gestures';
import { HAND } from './hands';
import { MOMENTS, type Movement } from './movement';
import { EXAMPLES, type TaughtSign } from './taught-signs';

const STORAGE_KEY = 'samjho.signs.v1';
/** What could not be read is moved here, and not lost. */
const UNREADABLE_KEY = 'samjho.signs.unreadable';
export const MAX_SIGNS = 300;

/** Positions are stored as whole thousandths of a palm, which is finer than the camera sees. */
const PRECISION = 1_000;

function pack(moments: number[][]) {
  const values = Int16Array.from(moments.flat(), (value) => Math.max(-32_767, Math.min(32_767, Math.round(value * PRECISION))));
  return btoa(Array.from(new Uint8Array(values.buffer), (byte) => String.fromCharCode(byte)).join(''));
}

function unpack(packed: string, width: number): number[][] | null {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(packed), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
  const rowBytes = width * 2;
  const rows = bytes.length / rowBytes;
  if (rows !== 1 && rows !== MOMENTS) return null;
  const values = new Int16Array(bytes.buffer);
  return Array.from({ length: rows }, (_, row) => Array.from(values.subarray(row * width, (row + 1) * width), (value) => value / PRECISION));
}

const MovementSchema = z
  .object({ hands: z.union([z.literal(1), z.literal(2)]), duration: z.number().min(0).max(5_000), moments: z.string().max(12_000) })
  .transform(({ hands, duration, moments }, context): Movement => {
    const unpacked = unpack(moments, HAND * hands);
    if (unpacked && (unpacked.length === 1) === (duration === 0)) return { hands, duration, moments: unpacked };
    context.addIssue({ code: 'custom', message: 'Unreadable movement' });
    return z.NEVER;
  });

const SignSchema = z.object({
  id: z.uuid(),
  phrase: z.string().trim().min(1).max(MAX_PHRASE_LENGTH),
  tolerance: z.number().min(0.05).max(0.5),
  examples: z.array(MovementSchema).min(1).max(EXAMPLES),
});
const FileSchema = z.object({ samjhoSigns: z.literal(1), signs: z.array(SignSchema).max(MAX_SIGNS) });
const StoredSchema = z.object({ samjhoSigns: z.literal(1), signs: z.array(z.unknown()) });

export function writeSigns(signs: readonly TaughtSign[]) {
  return JSON.stringify({
    samjhoSigns: 1,
    signs: signs.map((sign) => ({
      ...sign,
      examples: sign.examples.map((example) => ({ ...example, moments: pack(example.moments) })),
    })),
  });
}

/** Null when the text is not a file of signs. */
export function readSigns(text: string | null): TaughtSign[] | null {
  try {
    return FileSchema.parse(JSON.parse(text ?? '')).signs;
  } catch {
    return null;
  }
}

const none: TaughtSign[] = [];
const listeners = new Set<() => void>();
let current: TaughtSign[] | null = null;

/** One damaged sign does not take the others with it. */
function load(): TaughtSign[] {
  const text = window.localStorage.getItem(STORAGE_KEY);
  if (!text) return none;
  const signs: TaughtSign[] = [];
  let damaged = false;
  try {
    for (const stored of StoredSchema.parse(JSON.parse(text)).signs) {
      const sign = SignSchema.safeParse(stored);
      if (sign.success) signs.push(sign.data);
      else damaged = true;
    }
  } catch {
    damaged = true;
  }
  if (damaged) window.localStorage.setItem(UNREADABLE_KEY, text);
  return signs;
}

const getSigns = () => (current ??= load());

function show(signs: TaughtSign[]) {
  current = signs;
  listeners.forEach((listener) => listener());
}

/** Returns false, and changes nothing, when the browser has no room left. */
function change(edit: (signs: TaughtSign[]) => TaughtSign[]) {
  try {
    // Another tab may have changed them since.
    const signs = edit(load());
    if (signs.length > MAX_SIGNS) return false;
    window.localStorage.setItem(STORAGE_KEY, writeSigns(signs));
    show(signs);
    return true;
  } catch {
    return false;
  }
}

export const addSign = (sign: TaughtSign) => change((signs) => [...signs, sign]);
export const removeSign = (id: string) => change((signs) => signs.filter((sign) => sign.id !== id));
export const renameSign = (id: string, phrase: string) =>
  change((signs) => signs.map((sign) => (sign.id === id ? { ...sign, phrase } : sign)));

/** Adds signs from a file to the ones already here. Returns how many were new, or null if it could not. */
export function importSigns(text: string) {
  const imported = readSigns(text);
  if (!imported) return null;
  let added = 0;
  const done = change((signs) => {
    const byId = new Map(signs.map((sign) => [sign.id, sign]));
    for (const sign of imported) if (!byId.has(sign.id)) byId.set(sign.id, sign);
    added = byId.size - signs.length;
    return [...byId.values()];
  });
  return done ? added : null;
}

const onStorage = ({ key }: StorageEvent) => {
  if (key === STORAGE_KEY || key === null) show(load());
};

/** The signs this browser has been taught. */
export function useTaughtSigns() {
  return useSyncExternalStore(
    (listener) => {
      if (listeners.size === 0) window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
      };
    },
    getSigns,
    () => none,
  );
}
