import {
  ACT_RECORD_YEARS,
  CONSENT_RECORD_YEARS,
  LEAVING_DAYS,
  TAKE_BACK_DAYS,
} from '@rodnapamet/domain';
import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { Shell } from '../../../../src/shell/Shell.tsx';

const HERE = '/lichni-danni/profil';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profileData');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/**
 * Says what we keep about members now, and nothing about later. Whoever makes the site keep anything new
 * about them changes this page in the same pull request.
 */
export default function Page() {
  const t = useTranslations('profileData');
  const locale = useLocale();
  const privacy = addressOf('/lichni-danni', locale);
  const own = addressOf('/moyat-profil/danni', locale);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead>{t('about')}</Lead>
        <Lead>{t('entrance')}</Lead>
        <Lead>{t('change', { days: TAKE_BACK_DAYS })}</Lead>
        <Lead>{t('role')}</Lead>
        <Lead>{t('basis')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('devices.title')}</Stripe>
      <Parchment>
        <Lead>{t('devices.kept')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('consents.title')}</Stripe>
      <Parchment>
        <Lead>{t('consents.given')}</Lead>
        <Lead>{t('consents.takenBack', { years: CONSENT_RECORD_YEARS })}</Lead>
        <Lead>{t('consents.basis')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('copy.title')}</Stripe>
      <Parchment>
        <Lead>{t.rich('copy.how', { link: (text) => <a href={own}>{text}</a> })}</Lead>
        <Lead>{t('copy.record', { years: ACT_RECORD_YEARS })}</Lead>
      </Parchment>
      <Stripe tone="green">{t('leaving.title')}</Stripe>
      <Parchment>
        <Lead>
          {t.rich('leaving.how', { days: LEAVING_DAYS, link: (text) => <a href={own}>{text}</a> })}
        </Lead>
        <Lead>{t('leaving.heirs', { days: LEAVING_DAYS })}</Lead>
        <Lead>{t('leaving.stays')}</Lead>
        <Lead>{t.rich('rights', { link: (text) => <a href={privacy}>{text}</a> })}</Lead>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
