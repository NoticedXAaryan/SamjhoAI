import type { Metadata, Viewport } from 'next';
import './globals.css';

const description = 'Video meetings with live captions for everyone in the room, a readable transcript, and guest links that need no account.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'),
  title: { default: 'Samjho: meetings you can read', template: '%s | Samjho' },
  description,
  openGraph: { type: 'website', siteName: 'Samjho', title: 'Samjho: meetings you can read', description },
};

export const viewport: Viewport = { themeColor: '#ffffff' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
