import { CONSENT_RECORD_YEARS } from '@rodnapamet/domain';
import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { Shell } from '../../../../src/shell/Shell.tsx';

const HERE = '/lichni-danni/prinos';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('contributionData');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/**
 * Says what we keep when members agree to something or give something to the site. Whoever lets them give
 * anything new adds it here in the same pull request.
 */
export default function Page() {
  const t = useTranslations('contributionData');
  const profile = addressOf('/lichni-danni/profil', useLocale());
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead>{t('about')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('consents.title')}</Stripe>
      <Parchment>
        <Lead>{t('consents.given')}</Lead>
        <Lead>{t('consents.takenBack', { years: CONSENT_RECORD_YEARS })}</Lead>
        <Lead>{t('consents.basis')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('archive.title')}</Stripe>
      <Parchment>
        <Lead>{t('archive.kept')}</Lead>
        <Lead>{t('archive.seenBy')}</Lead>
        <Lead>{t('archive.stays')}</Lead>
        <Lead>{t('archive.basis')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('recognised.title')}</Stripe>
      <Parchment>
        <Lead>{t('recognised.kept')}</Lead>
        <Lead>{t('recognised.stays')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('corrections.title')}</Stripe>
      <Parchment>
        <Lead>{t('corrections.kept')}</Lead>
        <Lead>{t('corrections.seenBy')}</Lead>
        <Lead>{t('corrections.stays')}</Lead>
        <Lead>{t('corrections.basis')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('stewards.title')}</Stripe>
      <Parchment>
        <Lead>{t('stewards.kept')}</Lead>
        <Lead>{t('stewards.seenBy')}</Lead>
        <Lead>{t('stewards.name')}</Lead>
        <Lead>{t('stewards.basis')}</Lead>
        <Lead>{t.rich('more', { link: (text) => <a href={profile}>{text}</a> })}</Lead>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
