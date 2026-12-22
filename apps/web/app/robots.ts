import type { MetadataRoute } from 'next';
import { SITE_URL } from '../src/shell/places.ts';

/** Search engines may read every page. The interface for programs has nothing for them. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: new URL('/sitemap.xml', SITE_URL).href,
  };
}
