import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { DeleteAccountForm, NameForm, PasswordForm } from '@/components/account/AccountForms';
import { AppHeader } from '@/components/dashboard/AppHeader';
import { ThemeChoice } from '@/components/ui/ThemeControls';
import { getSession } from '@/server/auth';

export const metadata = { title: 'Your account' };

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect('/sign-in');

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-8">
      <AppHeader userName={session.user.name} />
      <main className="py-10">
        <h1 className="text-4xl font-bold">Your account</h1>
        <p className="mt-2 text-muted">{session.user.email}</p>
        <div className="mt-8 divide-y border-y">
          <Section title="Profile"><NameForm name={session.user.name} /></Section>
          <Section title="Display"><ThemeChoice /></Section>
          <Section title="Password"><PasswordForm /></Section>
          <Section title="Delete account"><DeleteAccountForm /></Section>
        </div>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 py-8 md:grid-cols-[14rem_1fr]">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="max-w-md">{children}</div>
    </section>
  );
}
