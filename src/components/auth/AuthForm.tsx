'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn, signUp } from '@/client/auth-client';
import { useAuthForm } from '@/client/useAuthForm';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { FormMessage } from '@/components/ui/FormMessage';
import { AuthPage } from './AuthPage';

interface Props {
  mode: 'sign-in' | 'sign-up';
  /** A path in this app to continue to. */
  next: string;
  /** This server can email a reset link. */
  canResetPassword?: boolean;
}

const linkClass = 'font-semibold text-accent underline';

export function AuthForm({ mode, next, canResetPassword }: Props) {
  const router = useRouter();
  const isSignUp = mode === 'sign-up';
  const { pending, message, onSubmit } = useAuthForm(
    (data) => {
      const email = String(data.get('email')).trim();
      const password = String(data.get('password'));
      return isSignUp
        ? signUp.email({ name: String(data.get('name')).trim(), email, password })
        : signIn.email({ email, password });
    },
    () => {
      router.push(next);
      router.refresh();
    },
  );
  const otherHref = `${isSignUp ? '/sign-in' : '/sign-up'}${next === '/dashboard' ? '' : `?callbackURL=${encodeURIComponent(next)}`}`;

  return (
    <AuthPage title={isSignUp ? 'Create your account' : 'Sign in'}>
      <form method="post" onSubmit={onSubmit} className="space-y-5">
        {isSignUp && (
          <Field label="Name" name="name" hint="Shown to people in your meetings." autoComplete="name" required minLength={2} maxLength={80} />
        )}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          hint={isSignUp ? 'At least 10 characters.' : undefined}
          autoComplete={isSignUp ? 'new-password' : 'current-password'}
          required
          minLength={isSignUp ? 10 : undefined}
        />
        <FormMessage message={message} />
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'One moment…' : isSignUp ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <div className="space-y-2">
        {canResetPassword && <p><Link href="/forgot-password" className={linkClass}>Forgot your password?</Link></p>}
        <p>
          {isSignUp ? 'Already have an account?' : 'New to Samjho?'}{' '}
          <Link href={otherHref} className={linkClass}>{isSignUp ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </div>
    </AuthPage>
  );
}
