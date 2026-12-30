import type { NextConfig } from 'next';
import { readdirSync } from 'node:fs';

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['postgres', 'mysql2'],
  // Only rewrite bundled IDs. Staff uploads still reach the dynamic image route.
  async rewrites() {
    return readdirSync('public/photos')
      .filter(file => /^[a-z0-9-]+\.webp$/.test(file))
      .map(file => ({ source: '/api/images/' + file.slice(0, -5), destination: '/photos/' + file }));
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }];
  },
};
export default config;
