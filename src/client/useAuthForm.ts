import { useState, type FormEvent } from 'react';
import type { Message } from '@/components/ui/FormMessage';

interface AuthResult {
  error?: { status?: number; message?: string } | null;
}

/**
 * Runs one Better Auth request per submit, and puts any failure into words.
 * Give the form `method="post"`, so that submitting before this code has loaded
 * never puts a password in the address bar.
 */
export function useAuthForm(request: (data: FormData) => Promise<AuthResult>, onSuccess: (form: HTMLFormElement) => string | void) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setMessage(null);
    try {
      const { error } = await request(new FormData(form));
      if (error) {
        setMessage({
          failed: true,
          text: error.status === 429
            ? 'Too many attempts. Wait a minute, then try again.'
            : error.message || 'That did not work. Try again.',
        });
      } else {
        const text = onSuccess(form);
        if (text) setMessage({ text, failed: false });
      }
    } catch {
      setMessage({ failed: true, text: 'Samjho could not be reached. Check your internet connection.' });
    }
    setPending(false);
  }

  return { pending, message, onSubmit: (event: FormEvent<HTMLFormElement>) => void submit(event) };
}
