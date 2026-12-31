import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/shared/cn';

export const inputClass = 'min-h-11 w-full rounded-lg border border-muted bg-bg px-3 text-ink placeholder:text-muted';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  hint?: ReactNode;
}

export function Field({ label, hint, id, className, ...props }: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={inputId} className="font-semibold">{label}</label>
      <input id={inputId} aria-describedby={hint ? hintId : undefined} className={inputClass} {...props} />
      {hint && <p id={hintId} className="text-sm text-muted">{hint}</p>}
    </div>
  );
}
