import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Phone } from '../../../src/accounts/Phone.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/vhod-s-telefon';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.phone');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** Lets in whoever has a telephone and no e-mail address. */
export default function Page() {
  const t = useTranslations('account.phone');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Phone>
          <Lead>{t('how')}</Lead>
        </Phone>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
