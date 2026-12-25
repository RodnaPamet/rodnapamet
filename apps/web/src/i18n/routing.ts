import { defineRouting } from 'next-intl/routing';

/** Each language has its own address, so pages can be cached and shared. */
export const routing = defineRouting({
  locales: ['bg', 'en'],
  defaultLocale: 'bg',
  localePrefix: 'as-needed',
  pathnames: {
    '/': '/',
    '/veruyu': { bg: '/veruyu', en: '/creed' },
    '/pishi-ni': { bg: '/pishi-ni', en: '/write-to-us' },
    '/saratnitsi': { bg: '/saratnitsi', en: '/companions' },
    '/mesta': { bg: '/mesta', en: '/places' },
    '/popravka': { bg: '/popravka', en: '/correction' },
    '/popravki': { bg: '/popravki', en: '/corrections' },
    '/lichni-danni': { bg: '/lichni-danni', en: '/privacy' },
    '/lichni-danni/profil': { bg: '/lichni-danni/profil', en: '/privacy/profile' },
    '/lichni-danni/prinos': { bg: '/lichni-danni/prinos', en: '/privacy/contributions' },
    '/lichni-danni/iskane': { bg: '/lichni-danni/iskane', en: '/privacy/request' },
    '/potvardi-iskane': { bg: '/potvardi-iskane', en: '/confirm-request' },
    '/vhod-s-telefon': { bg: '/vhod-s-telefon', en: '/sign-in-by-phone' },
    '/vhod-s-profil': { bg: '/vhod-s-profil', en: '/sign-in-with-profile' },
    '/zabravena-tayna-duma': { bg: '/zabravena-tayna-duma', en: '/forgotten-password' },
    '/nova-tayna-duma': { bg: '/nova-tayna-duma', en: '/new-password' },
    '/potvardi-adresa': { bg: '/potvardi-adresa', en: '/confirm-address' },
    '/spri-promyanata': { bg: '/spri-promyanata', en: '/stop-change' },
    '/potvardi-novini': { bg: '/potvardi-novini', en: '/confirm-news' },
    '/ottegli-saglasie': { bg: '/ottegli-saglasie', en: '/withdraw-consent' },
    '/moyat-profil': { bg: '/moyat-profil', en: '/my-profile' },
    '/moyat-profil/vhod': { bg: '/moyat-profil/vhod', en: '/my-profile/sign-in' },
    '/moyat-profil/klyuchove': { bg: '/moyat-profil/klyuchove', en: '/my-profile/passkeys' },
    '/moyat-profil/saglasiya': { bg: '/moyat-profil/saglasiya', en: '/my-profile/consents' },
    '/moyat-profil/danni': { bg: '/moyat-profil/danni', en: '/my-profile/my-data' },
    '/ekip': { bg: '/ekip', en: '/team' },
    '/ekip/zapis': { bg: '/ekip/zapis', en: '/team/record' },
    '/ekip/iskaniya': { bg: '/ekip/iskaniya', en: '/team/requests' },
    '/ekip/izgubeni-profili': { bg: '/ekip/izgubeni-profili', en: '/team/lost-accounts' },
    '/ekip/saglasiya': { bg: '/ekip/saglasiya', en: '/team/consents' },
    '/oblast/[slug]': { bg: '/oblast/[slug]', en: '/region/[slug]' },
    '/oblast/[slug]/[municipality]': {
      bg: '/oblast/[slug]/[municipality]',
      en: '/region/[slug]/[municipality]',
    },
    '/zemya/[slug]': { bg: '/zemya/[slug]', en: '/land/[slug]' },
    '/zemya/[slug]/[municipality]': {
      bg: '/zemya/[slug]/[municipality]',
      en: '/land/[slug]/[municipality]',
    },
    '/grad/[settlement]': { bg: '/grad/[settlement]', en: '/town/[settlement]' },
    '/selo/[settlement]': { bg: '/selo/[settlement]', en: '/village/[settlement]' },
    '/obraztsi': { bg: '/obraztsi', en: '/patterns' },
    '/obraztsi/selo': { bg: '/obraztsi/selo', en: '/patterns/village' },
    '/obraztsi/prazno-selo': { bg: '/obraztsi/prazno-selo', en: '/patterns/empty-village' },
    '/obraztsi/arhiv': { bg: '/obraztsi/arhiv', en: '/patterns/archive' },
    '/obraztsi/darvo': { bg: '/obraztsi/darvo', en: '/patterns/tree' },
  },
  // A visitor gets the page of the address, whatever the browser says, and no cookie.
  localeDetection: false,
  localeCookie: false,
  // The pages name their other versions themselves: see addressesFor.
  alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];
