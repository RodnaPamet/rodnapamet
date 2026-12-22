import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { locale as localeOfAddress } from 'next/root-params';
import { MESSAGES } from './messages.ts';
import { routing } from './routing.ts';

export default getRequestConfig(async () => {
  const locale = await localeOfAddress();
  if (!hasLocale(routing.locales, locale)) notFound();
  return { locale, messages: MESSAGES[locale], timeZone: 'Europe/Sofia' };
});
