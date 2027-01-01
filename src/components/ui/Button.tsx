import type { ComponentProps } from 'react';
import { cn } from '@/shared/cn';

const variants = {
  primary: 'bg-accent text-accent-ink hover:opacity-90',
  secondary: 'border border-line bg-bg text-ink hover:bg-raised',
  quiet: 'text-ink hover:bg-raised',
  stop: 'bg-stop text-white hover:opacity-90',
};

const sizes = {
  sm: 'min-h-11 px-3 text-sm lg:min-h-9',
  md: 'min-h-11 px-4',
  lg: 'min-h-13 px-6 text-lg',
};

interface ButtonStyle {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

/** For links that should look like buttons. */
export function buttonClass({ variant = 'primary', size = 'md' }: ButtonStyle = {}, className?: string) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap disabled:opacity-50 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({ variant, size, className, type = 'button', ...props }: ButtonStyle & ComponentProps<'button'>) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}
