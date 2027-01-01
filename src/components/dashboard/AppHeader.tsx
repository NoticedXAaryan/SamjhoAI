import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { buttonClass } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeControls';
import { SignOutButton } from './SignOutButton';

export function AppHeader({ userName }: { userName: string }) {
  return (
    <header className="flex items-center justify-between gap-4 border-b py-3">
      <Link href="/dashboard" aria-label="Your meetings" className="flex"><BrandLogo /></Link>
      <nav aria-label="Account" className="flex min-w-0 items-center">
        <ThemeToggle />
        <Link href="/account" className={buttonClass({ variant: 'quiet', size: 'sm' }, 'min-w-0 min-h-11')}>
          <span className="truncate"><span className="sr-only">Account: </span>{userName}</span>
        </Link>
        <SignOutButton />
      </nav>
    </header>
  );
}
