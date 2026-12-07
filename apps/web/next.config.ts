import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// Config-only environment checks. next.config.ts is transpiled to plain CJS by
// `next start`, which cannot resolve local TypeScript imports (e.g. ./lib/env),
// so keep these inline instead of importing them.
const isDevelopment = process.env.NODE_ENV === 'development';
const isProductionBuild = process.env.NODE_ENV === 'production';
const internalApiOrigin = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // The pruned Web image does not contain API-owned Playwright fixtures.
  typescript: { tsconfigPath: isProductionBuild ? 'tsconfig.build.json' : 'tsconfig.json' },
  allowedDevOrigins: [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://192.168.1.112',
  ],
  reactStrictMode: true,
  logging: {
    incomingRequests: {
      ignore: [
        /\/(?:en|ms|zh-CN)\/auth\/action(?:[/?]|$)/,
        /\/api\/v1\/auth\/firebase\/mailbox\/callback\//,
      ],
    },
  },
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
          ...(isProductionBuild
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
            : []),
        ],
      },
      {
        source: '/:locale(en|ms|zh-CN)/auth/action',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
      {
        source: '/__/auth/:asset',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
  async rewrites() {
    // Development and the e2e web server proxy same-origin API and Socket.IO calls
    // (realtime.md §1); production relies on the edge (Caddy) routing both paths.
    if (isDevelopment || process.env.PLAYWRIGHT_API_REWRITE === '1') {
      return [
        { source: '/api/:path*', destination: `${internalApiOrigin}/api/:path*` },
        { source: '/socket.io/:path*', destination: `${internalApiOrigin}/socket.io/:path*` },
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
