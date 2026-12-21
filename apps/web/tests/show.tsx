import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { MESSAGES } from '../src/i18n/messages.ts';
import type { Locale } from '../src/i18n/routing.ts';

/** Draws a part of the site with the texts of one language. */
export const show = (part: ReactNode, locale: Locale = 'bg') =>
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="Europe/Sofia">
      {part}
    </NextIntlClientProvider>,
  );
