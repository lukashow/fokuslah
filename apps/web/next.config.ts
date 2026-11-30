import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@fokuslah/ui',
    '@fokuslah/schemas',
    '@fokuslah/shared',
    '@fokuslah/contracts',
  ],
};

export default nextConfig;
