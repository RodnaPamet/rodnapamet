import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Account } from '../../../src/accounts/Account.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { Shell } from '../../../src/shell/Shell.tsx';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/nova-tayna-duma';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('account.newPassword'))('title'));
}

/** The link in the letter to whoever forgot their password leads here. */
export default function Page() {
  const t = useTranslations('account.newPassword');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Account way="newPassword">
          <Lead>{t('how')}</Lead>
        </Account>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
