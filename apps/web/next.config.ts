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
    ];
  },
  async rewrites() {
    // Dev and web e2e (PLAYWRIGHT_API_REWRITE=1) proxy same-origin /api calls to the
    // API; production relies on the edge (Caddy) routing /api/* to the API container.
    if (isDevelopment() || process.env.PLAYWRIGHT_API_REWRITE === '1') {
      return [{ source: '/api/:path*', destination: `${getInternalApiOrigin()}/api/:path*` }];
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
