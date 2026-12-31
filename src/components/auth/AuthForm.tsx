'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn, signUp } from '@/client/auth-client';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';

interface Props {
  mode: 'sign-in' | 'sign-up';
  /** A path in this app to continue to. */
  next: string;
}

export function AuthForm({ mode, next }: Props) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const isSignUp = mode === 'sign-up';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim();
    const password = String(data.get('password'));
    setError('');
    setPending(true);
    try {
      const result = isSignUp
        ? await signUp.email({ name: String(data.get('name')).trim(), email, password })
        : await signIn.email({ email, password });
      if (result.error) {
        setError(result.error.status === 429
          ? 'Too many attempts. Wait a minute, then try again.'
          : result.error.message ?? 'That did not work. Try again.');
        setPending(false);
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError('Samjho could not be reached. Check your internet connection.');
      setPending(false);
    }
  }

  const otherHref = `${isSignUp ? '/sign-in' : '/sign-up'}${next === '/dashboard' ? '' : `?callbackURL=${encodeURIComponent(next)}`}`;

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-4 py-10">
      <Link href="/" aria-label="Samjho home" className="justify-self-start"><BrandLogo /></Link>
      <h1 className="text-4xl font-bold">{isSignUp ? 'Create your account' : 'Sign in'}</h1>
      <form onSubmit={(event) => void submit(event)} className="space-y-5">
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
        {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? 'One moment…' : isSignUp ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <p>
        {isSignUp ? 'Already have an account?' : 'New to Samjho?'}{' '}
        <Link href={otherHref} className="font-semibold text-accent underline">{isSignUp ? 'Sign in' : 'Create an account'}</Link>
      </p>
    </main>
  );
}
