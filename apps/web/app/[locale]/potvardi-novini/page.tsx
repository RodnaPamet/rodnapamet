import { textToAsk } from '@rodnapamet/core/consent/texts';
import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Account } from '../../../src/accounts/Account.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/potvardi-novini';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('account.confirmNews');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** For the letter to somebody without an account who wants our news. Here they agree to it. */
export default function Page() {
  const t = useTranslations('account.confirmNews');
  const language = useLocale();
  const { text, version } = textToAsk('news', language);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Account way="confirmNews" also={{ textVersion: version, language }}>
          <p>{t('how')}</p>
          <Lead>{text}</Lead>
        </Account>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
