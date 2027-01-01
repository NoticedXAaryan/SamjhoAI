export interface Message {
  text: string;
  failed: boolean;
}

/** The outcome of a form, announced to screen readers. */
export function FormMessage({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <p role={message.failed ? 'alert' : 'status'} className={message.failed ? 'font-semibold text-danger' : 'font-semibold'}>
      {message.text}
    </p>
  );
}
