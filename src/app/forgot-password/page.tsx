import { AuthPage } from '@/components/auth/AuthPage';
import { RequestResetForm } from '@/components/auth/PasswordResetForms';
import { canSendMail } from '@/server/mail';

export const metadata = { title: 'Forgot your password' };

export default function ForgotPasswordPage() {
  return (
    <AuthPage title="Forgot your password?">
      {canSendMail()
        ? <RequestResetForm />
        : <p className="text-lg">This server cannot send email. Ask whoever runs it to help you get back in.</p>}
    </AuthPage>
  );
}
