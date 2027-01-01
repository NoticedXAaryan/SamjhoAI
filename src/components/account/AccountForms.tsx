'use client';

import { useRouter } from 'next/navigation';
import { authClient } from '@/client/auth-client';
import { useAuthForm } from '@/client/useAuthForm';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { FormMessage } from '@/components/ui/FormMessage';

export function NameForm({ name }: { name: string }) {
  const router = useRouter();
  const { pending, message, onSubmit } = useAuthForm(
    (data) => authClient.updateUser({ name: String(data.get('name')).trim() }),
    () => {
      router.refresh();
      return 'Saved.';
    },
  );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <Field label="Name" name="name" hint="Shown to people in your meetings." defaultValue={name} autoComplete="name" required minLength={2} maxLength={80} />
      <FormMessage message={message} />
      <Button type="submit" variant="secondary" disabled={pending}>Save name</Button>
    </form>
  );
}

export function PasswordForm() {
  const { pending, message, onSubmit } = useAuthForm(
    (data) => authClient.changePassword({
      currentPassword: String(data.get('current')),
      newPassword: String(data.get('new')),
      revokeOtherSessions: true,
    }),
    (form) => {
      form.reset();
      return 'Password changed. You are signed out on your other devices.';
    },
  );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
      <Field label="New password" name="new" type="password" hint="At least 10 characters." autoComplete="new-password" minLength={10} required />
      <FormMessage message={message} />
      <Button type="submit" variant="secondary" disabled={pending}>Change password</Button>
    </form>
  );
}

export function DeleteAccountForm() {
  const router = useRouter();
  const { pending, message, onSubmit } = useAuthForm(
    (data) => authClient.deleteUser({ password: String(data.get('password')) }),
    () => {
      router.push('/');
      router.refresh();
    },
  );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4">
      <p>
        Deletes your account, your meetings and their transcripts, straight away and for good. What you said in other
        people’s meetings stays in their transcripts.
      </p>
      <Field label="Password, to confirm" name="password" type="password" autoComplete="current-password" required />
      <FormMessage message={message} />
      <Button type="submit" variant="stop" disabled={pending}>Delete my account</Button>
    </form>
  );
}
