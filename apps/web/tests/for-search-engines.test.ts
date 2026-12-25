import { expect, it } from 'vitest';
import robots from '../app/robots.ts';

// The list of the pages is tested in areas.test.tsx, because a part of it comes from the database.
it('lets them read everything but the interface for programs', () => {
  expect(robots()).toEqual({
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: 'https://www.rodnapamet.bg/sitemap.xml',
  });
});
