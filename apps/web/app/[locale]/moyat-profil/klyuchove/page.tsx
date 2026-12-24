import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { Passkeys } from '../../../../src/accounts/Passkeys.tsx';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';

const HERE = '/moyat-profil/klyuchove';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('passkeys');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('passkeys');
  const ways = useTranslations('ways');
  const back = addressOf('/moyat-profil/vhod', useLocale());
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Passkeys>
          <Lead>{t('about')}</Lead>
          <p>{t('whose')}</p>
        </Passkeys>
        <p>
          <a href={back}>{ways('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
