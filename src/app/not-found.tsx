import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { buttonClass } from '@/components/ui/Button';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center px-6">
      <div className="max-w-lg space-y-5">
        <BrandLogo />
        <h1 className="text-3xl font-bold">There is nothing at this address</h1>
        <p className="text-lg">If somebody sent you a meeting link, check that you copied all of it, or ask them to send it again.</p>
        <Link href="/" className={buttonClass()}>Go to the home page</Link>
      </div>
    </main>
  );
}
