import Image from 'next/image';
import { cn } from '@/shared/cn';

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-xl font-bold', className)}>
      <Image src="/logo.png" alt="" width={32} height={32} priority />
      Samjho
    </span>
  );
}
