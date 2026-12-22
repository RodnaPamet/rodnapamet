import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Slip } from '../../../src/consents/Slip.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/ottegli-saglasie';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consents.slip');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

export default function Page() {
  const t = useTranslations('consents.slip');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Slip>
          <Lead>{t('how')}</Lead>
        </Slip>
        <p>
          {t.rich('help', {
            email: () => <a href={`mailto:${OUR_EMAIL}`}>{OUR_EMAIL}</a>,
          })}
        </p>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
