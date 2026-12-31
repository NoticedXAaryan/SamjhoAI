'use client';

import { useRouter } from 'next/navigation';
import { signOut } from '@/client/auth-client';
import { Button } from '@/components/ui/Button';

export function SignOutButton() {
  const router = useRouter();

  async function leave() {
    await signOut();
    router.push('/');
    router.refresh();
  }

  return (
    <Button size="sm" variant="quiet" onClick={() => void leave()}>
      Sign out
    </Button>
  );
}
