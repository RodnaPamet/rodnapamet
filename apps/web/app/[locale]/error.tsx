'use client';

import { useParams } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { Broken } from '../../src/broken/Broken.tsx';
import { routing } from '../../src/i18n/routing.ts';

/** Takes the place of a page that failed. */
export default function ErrorPage({ error }: { readonly error: Error & { digest?: string } }) {
  const { locale } = useParams();
  return (
    <Broken
      locale={hasLocale(routing.locales, locale) ? locale : routing.defaultLocale}
      error={error}
    />
  );
}
