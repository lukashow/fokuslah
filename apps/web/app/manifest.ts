import type { MetadataRoute } from 'next';

/** Install artwork is first-party; offline navigation belongs to M6-04. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Fokuslah!',
    short_name: 'Fokuslah!',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#2563eb',
    background_color: '#ffffff',
    icons: [
      { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
