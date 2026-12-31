import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { WaysIn } from '../../../../src/accounts/WaysIn.tsx';
import { addressOf } from '../../../../src/shell/places.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/moyat-profil/vhod';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('ways'))('title'));
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('ways');
  const profile = addressOf('/moyat-profil', useLocale());
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <WaysIn>
          <Lead>{t('about')}</Lead>
        </WaysIn>
        <p>
          <a href={profile}>{t('back')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
