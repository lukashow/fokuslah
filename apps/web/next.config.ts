import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { getInternalApiOrigin, isDevelopment, isProductionBuild } from './lib/env';

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://192.168.1.112:3000',
    'cadillac-effect-hobbies-therapist.trycloudflare.com',
  ],
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/models/screen-siglip-v1/:asset*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'",
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), display-capture=(self), geolocation=()',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          ...(isProductionBuild()
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
            : []),
        ],
      },
    ];
  },
  async rewrites() {
    // Development and the e2e web server proxy same-origin API and Socket.IO calls
    // (realtime.md §1); production relies on the edge (Caddy) routing both paths.
    if (isDevelopment() || process.env.PLAYWRIGHT_API_REWRITE === '1') {
      return [
        { source: '/api/:path*', destination: `${getInternalApiOrigin()}/api/:path*` },
        { source: '/socket.io/:path*', destination: `${getInternalApiOrigin()}/socket.io/:path*` },
      ];
    }
    return [];
  },
  transpilePackages: [
    '@fokuslah/ui',
    '@fokuslah/schemas',
    '@fokuslah/shared',
    '@fokuslah/contracts',
  ],
};

export default createNextIntlPlugin('./i18n/request.ts')(nextConfig);
