import { listFigures } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Figures } from '../../../src/figures/Figures.tsx';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/kak-pazim-arhiva';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('care');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** Who looks at what, what becomes of a report, and how often all of that has happened. */
export default function Page() {
  const t = useTranslations('care');
  const locale = useLocale();
  const contact = addressOf('/pishi-ni', locale);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead>{t('before')}</Lead>
        <Lead>{t('reports')}</Lead>
        <Lead>{t('answer')}</Lead>
        <Lead>{t('removal')}</Lead>
        <Lead>{t.rich('contact', { link: (text) => <a href={contact}>{text}</a> })}</Lead>
      </Parchment>
      <Stripe tone="green">{t('figures')}</Stripe>
      <Parchment>
        <noscript>
          <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Figures from={listFigures.path} language={locale} />
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
