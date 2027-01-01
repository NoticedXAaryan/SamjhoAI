import { AuthForm } from '@/components/auth/AuthForm';
import { canSendMail } from '@/server/mail';
import { safeNextPath } from '@/shared/safe-path';

export const metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ callbackURL?: string }> }) {
  return <AuthForm mode="sign-in" next={safeNextPath((await searchParams).callbackURL)} canResetPassword={canSendMail()} />;
}
