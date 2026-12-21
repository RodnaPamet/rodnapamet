import { defineRouting } from 'next-intl/routing';

/** Each language has its own address, so pages can be cached and shared. */
export const routing = defineRouting({
  locales: ['bg', 'en'],
  defaultLocale: 'bg',
  localePrefix: 'as-needed',
  pathnames: {
    '/': '/',
    '/oblast/[slug]': { bg: '/oblast/[slug]', en: '/region/[slug]' },
  },
  // A visitor gets the page of the address, whatever the browser says, and no cookie.
  localeDetection: false,
  localeCookie: false,
  // The pages name their other versions themselves: see addressesFor.
  alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];
