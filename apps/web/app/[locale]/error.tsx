'use client';

import { useParams } from 'next/navigation';
import { Broken } from '../../src/broken/Broken.tsx';
import { DEFAULT_LOCALE, LOCALES } from '../../src/i18n/locales.ts';

/** Takes the place of a page that failed. */
export default function ErrorPage({ error }: { readonly error: Error & { digest?: string } }) {
  const { locale } = useParams();
  return (
    <Broken locale={LOCALES.find((known) => known === locale) ?? DEFAULT_LOCALE} error={error} />
  );
}
