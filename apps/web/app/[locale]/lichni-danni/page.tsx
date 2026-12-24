import { CONSENT_RECORD_YEARS, REQUEST_RECORD_YEARS } from '@rodnapamet/domain';
import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/lichni-danni';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/**
 * Says what the site does now, and nothing about later. Whoever makes it keep or send anything new
 * changes this page in the same pull request.
 */
export default function Page() {
  const t = useTranslations('privacy');
  const locale = useLocale();
  const contact = addressOf('/pishi-ni', locale);
  const profile = addressOf('/lichni-danni/profil', locale);
  const slip = addressOf('/ottegli-saglasie', locale);
  const request = addressOf('/lichni-danni/iskane', locale);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('only')}</Lead>
        <Lead>{t.rich('contact', { link: (text) => <a href={contact}>{text}</a> })}</Lead>
        <Lead>{t.rich('account', { link: (text) => <a href={profile}>{text}</a> })}</Lead>
        <Lead>
          {t.rich('news', {
            years: CONSENT_RECORD_YEARS,
            link: (text) => <a href={slip}>{text}</a>,
          })}
        </Lead>
        <Lead>{t('requests', { years: REQUEST_RECORD_YEARS })}</Lead>
        <Lead>{t('counting')}</Lead>
        <Lead>{t('cookies')}</Lead>
        <Lead>{t('network')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('rights.title')}</Stripe>
      <Parchment>
        <Lead>{t.rich('rights.ask', { link: (text) => <a href={request}>{text}</a> })}</Lead>
        <Lead>
          {t.rich('rights.complain', {
            link: (text) => <a href="https://www.cpdp.bg">{text}</a>,
          })}
        </Lead>
      </Parchment>
      <Stripe tone="green">{t('company.title')}</Stripe>
      <Parchment>
        <Lead>{t('company.name')}</Lead>
        <Lead>
          <a href={`mailto:${OUR_EMAIL}`}>{OUR_EMAIL}</a>
        </Lead>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
