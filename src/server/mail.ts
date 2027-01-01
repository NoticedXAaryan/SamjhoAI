import 'server-only';
import { createTransport } from 'nodemailer';
import { getMailEnvironment } from './env';

export const canSendMail = () => getMailEnvironment() !== null;

export async function sendMail(message: { to: string; subject: string; text: string }) {
  const mail = getMailEnvironment();
  if (!mail) throw new Error('This server is not set up to send email.');
  await createTransport(mail.smtpUrl).sendMail({ from: mail.from, ...message });
}
