import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { siteHeaders } from './src/http/site-headers.ts';
import { MEDIA_URL } from './src/media.ts';

const media = new URL(MEDIA_URL);

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The rules for this repository are in CLAUDE.md. Next would write its own file beside them.
  agentRules: false,
  // Puts the server and only what it needs into one folder. "pnpm start" and the image run that.
  output: 'standalone',
  cacheHandler: path.join(import.meta.dirname, 'cache-handler.ts'),
  headers: siteHeaders,
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  // These are TypeScript sources, not built packages.
  transpilePackages: [
    '@rodnapamet/contracts',
    '@rodnapamet/core',
    '@rodnapamet/db',
    '@rodnapamet/domain',
    '@rodnapamet/ui',
  ],
  experimental: {
    agentUpgrade: false,
    // Without this every page loads the styles of all others in one file. The higher the number, the
    // fewer styles of large pages come along with small ones. "budget.test.ts" shows what it does.
    cssChunking: { type: 'graph', requestCost: 100_000, weightDistribution: 6 },
  },
  images: {
    // The lower one is for photographs behind other things.
    qualities: [45, 75],
    remotePatterns: [
      { protocol: media.protocol === 'http:' ? 'http' : 'https', hostname: media.hostname },
    ],
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
