import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Shell } from '../../../src/shell/Shell.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('closed');
  return { title: t('title'), robots: { index: false } };
}

/** Shown for every address while the site is closed: see proxy.ts. */
export default function Page() {
  const t = useTranslations('closed');
  return (
    <Shell here="/">
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment tall>
        <Lead>{t('text')}</Lead>
      </Parchment>
    </Shell>
  );
}
