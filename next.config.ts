import type { NextConfig } from 'next';
import { validateBuildEnvironment } from './src/server/env';

validateBuildEnvironment(process.env);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  outputFileTracingRoot: process.cwd(),
  redirects: async () => [
    { source: '/meeting/:id/summary', destination: '/meeting/:id/transcript', permanent: true },
  ],
};

export default nextConfig;
