import Link from 'next/link';
import { AuthPage } from '@/components/auth/AuthPage';
import { ChoosePasswordForm } from '@/components/auth/PasswordResetForms';
import { buttonClass } from '@/components/ui/Button';

// The address holds the reset token, so it must not be passed on to other sites.
export const metadata = { title: 'Choose a new password', referrer: 'no-referrer' as const, robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthPage title="Choose a new password">
      {typeof token === 'string' ? <ChoosePasswordForm token={token} /> : (
        <>
          <p className="text-lg">This link has expired or was already used.</p>
          <Link href="/forgot-password" className={buttonClass()}>Send a new link</Link>
        </>
      )}
    </AuthPage>
  );
}
