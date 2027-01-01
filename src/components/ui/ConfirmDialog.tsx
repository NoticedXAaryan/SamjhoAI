'use client';

import type { ReactNode } from 'react';
import { AlertDialog } from 'radix-ui';
import { buttonClass } from './Button';

interface Props {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  /** The control that opens the dialog. */
  children: ReactNode;
}

export function ConfirmDialog({ title, description, confirmLabel, onConfirm, children }: Props) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>{children}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-night/70" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(92vw,26rem)] -translate-1/2 rounded-xl border bg-bg p-6 text-ink">
          <AlertDialog.Title className="text-xl font-bold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-muted">{description}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-3">
            <AlertDialog.Cancel className={buttonClass({ variant: 'secondary' })}>Go back</AlertDialog.Cancel>
            <AlertDialog.Action className={buttonClass({ variant: 'stop' })} onClick={onConfirm}>
              {confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
