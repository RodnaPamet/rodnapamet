import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Account } from '../../../src/accounts/Account.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/zabravena-tayna-duma';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.forgotten');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** Asks for a letter with a link to the page where a new password is chosen. */
export default function Page() {
  const t = useTranslations('account.forgotten');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Account way="forgotten">
          <Lead>{t('how')}</Lead>
        </Account>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
