import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Samjho',
    short_name: 'Samjho',
    description: 'Video meetings you can read.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [{ src: '/logo.png', sizes: '512x512', type: 'image/png' }],
  };
}
