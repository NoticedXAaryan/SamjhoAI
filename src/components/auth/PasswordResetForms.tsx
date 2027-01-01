'use client';

import { useRouter } from 'next/navigation';
import { authClient } from '@/client/auth-client';
import { useAuthForm } from '@/client/useAuthForm';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { FormMessage } from '@/components/ui/FormMessage';

export function RequestResetForm() {
  const { pending, message, onSubmit } = useAuthForm(
    (data) => authClient.requestPasswordReset({ email: String(data.get('email')).trim(), redirectTo: '/reset-password' }),
    // The same whether or not there is an account, so this form cannot be used to look people up.
    () => 'If that address has an account, a link is on its way. Check your spam folder too.',
  );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <Field label="Email" name="email" type="email" hint="We will send a link to choose a new password." autoComplete="email" required />
      <FormMessage message={message} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>Send link</Button>
    </form>
  );
}

export function ChoosePasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { pending, message, onSubmit } = useAuthForm(
    (data) => authClient.resetPassword({ token, newPassword: String(data.get('password')) }),
    () => router.push('/sign-in'),
  );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      <Field
        label="New password"
        name="password"
        type="password"
        hint="At least 10 characters. You will be signed out everywhere else."
        autoComplete="new-password"
        minLength={10}
        required
      />
      <FormMessage message={message} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>Save password</Button>
    </form>
  );
}
