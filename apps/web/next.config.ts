import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { siteHeaders } from './src/http/site-headers.ts';
import { PHOTOGRAPHS } from './src/media.ts';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The rules for this repository are in CLAUDE.md. Next would write its own file beside them.
  agentRules: false,
  // Puts the server and only what it needs into one folder. "pnpm start" and the image run that.
  output: 'standalone',
  cacheHandler: path.join(import.meta.dirname, 'cache-handler.ts'),
  headers: siteHeaders,
  // A page that is older than its `revalidate` still goes to whoever asks first, while it is made
  // again for the next one. After an hour nobody gets the old one any more, however few ask.
  expireTime: 60 * 60,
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
    // After this many seconds visitors would get the original, which weighs up to 7 MB.
    imgOptTimeoutInSeconds: 60,
    // Without this every page loads the styles of all others in one file. The more a request may
    // cost, the more styles that a page does not need come along with it. These numbers were found by
    // trying, and a new kind of page can move the parts: "budget.test.ts" shows what they do.
    cssChunking: { type: 'graph', requestCost: 50_000, weightDistribution: 11.1 },
  },
  images: {
    // The first is a fraction of the size of the second. Not every browser knows it.
    formats: ['image/avif', 'image/webp'],
    // The lower one is for photographs behind other things.
    qualities: [55, 75],
    // Making one takes a second or two, so each is kept for a month.
    minimumCacheTTL: 31 * 24 * 60 * 60,
    // The widths of screens, and 2048 for what is 1000 wide on a sharp one. Above the last one a
    // photograph only becomes heavier, not better.
    deviceSizes: [640, 828, 1080, 1200, 1440, 1920, 2048, 2560],
    remotePatterns: PHOTOGRAPHS.map((photograph) => new URL(photograph)),
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(config);
