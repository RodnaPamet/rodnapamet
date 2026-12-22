import { Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Arrival } from '../../../src/accounts/Arrival.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/vhod-s-profil';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.arrival');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** Google and Apple send people back here, by way of our API. */
export default function Page() {
  const t = useTranslations('account.arrival');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Arrival />
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
