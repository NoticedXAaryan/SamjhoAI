import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ThemeToggle } from '@/components/ui/ThemeControls';

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-4 py-10">
      <div className="flex items-center justify-between">
        <Link href="/" aria-label="Samjho home" className="flex"><BrandLogo /></Link>
        <ThemeToggle />
      </div>
      <h1 className="text-4xl font-bold">{title}</h1>
      {children}
    </main>
  );
}
