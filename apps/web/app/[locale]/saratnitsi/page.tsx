import { Lead, Parchment, RibbonLink, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/saratnitsi';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('supporters');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** Ways to help. Whoever gives money does that at another company, so nothing about it passes here. */
export default function Page() {
  const t = useTranslations('supporters');
  const contact = addressOf('/pishi-ni', useLocale());
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('call')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('help.title')}</Stripe>
      <Parchment>
        <Lead>{t('help.story')}</Lead>
        <Lead>{t('help.skill')}</Lead>
        <Lead>{t('help.share')}</Lead>
        <RibbonLink href={contact}>{t('help.write')}</RibbonLink>
      </Parchment>
      <Stripe tone="green">{t('donations.title')}</Stripe>
      <Parchment>
        <Lead>{t('donations.none')}</Lead>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
