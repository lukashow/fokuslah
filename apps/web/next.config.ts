import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { getInternalApiOrigin, isDevelopment, isProductionBuild } from './lib/env';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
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
      {
        // SPIKE M3-01: the classic worker's own policy (the proxy skips /models).
        source: '/models/monitoring.worker.js',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
          },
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
