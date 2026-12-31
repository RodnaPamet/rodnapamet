'use client';

import '@rodnapamet/ui/styles.css';
import { Broken } from '../src/broken/Broken.tsx';
import { DEFAULT_LOCALE, LOCALES } from '../src/i18n/locales.ts';

/**
 * Takes the place of everything when even the frame around the pages failed. At that point nobody
 * knows the language, so it speaks both.
 */
export default function GlobalError({ error }: { readonly error: Error & { digest?: string } }) {
  return (
    <html lang={DEFAULT_LOCALE}>
      <body>
        {LOCALES.map((locale) => (
          <Broken key={locale} locale={locale} error={error} />
        ))}
      </body>
    </html>
  );
}
