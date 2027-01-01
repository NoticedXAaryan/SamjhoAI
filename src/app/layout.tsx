import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { getAuthEnvironment } from '@/server/env';
import { parseTheme, THEME_COOKIE } from '@/shared/theme';
import './globals.css';

const title = 'Samjho: meetings you can read';
const description = 'Video meetings with live captions for everyone in the room, a readable transcript, and guest links that need no account.';

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(getAuthEnvironment().BETTER_AUTH_URL ?? 'http://localhost:3000'),
    title: { default: title, template: '%s | Samjho' },
    description,
    openGraph: { type: 'website', siteName: 'Samjho', title, description },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#12131f' },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" data-theme={theme === 'system' ? undefined : theme}>
      <body>{children}</body>
    </html>
  );
}
