import { AuthForm } from '@/components/auth/AuthForm';
import { safeNextPath } from '@/shared/safe-path';

export const metadata = { title: 'Create account' };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ callbackURL?: string }> }) {
  return <AuthForm mode="sign-up" next={safeNextPath((await searchParams).callbackURL)} />;
}
