import type { NextConfig } from 'next';
import { validateProductionEnvironment } from './src/server/env';

// A server refuses to start without its settings. Vercel has no start to refuse,
// so a build without them must fail, or it would replace a working site.
if (process.env.VERCEL && process.env.NODE_ENV === 'production') validateProductionEnvironment(process.env);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  outputFileTracingRoot: process.cwd(),
  redirects: async () => [
    { source: '/meeting/:id/summary', destination: '/meeting/:id/transcript', permanent: true },
  ],
};

export default nextConfig;
