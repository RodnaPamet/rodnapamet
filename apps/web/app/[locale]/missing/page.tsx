import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('notFound');
  return { title: t('title'), robots: { index: false } };
}

/**
 * Shown for every address that does not exist: see proxy.ts. The function "notFound" of Next would
 * send an empty page, which only appears where scripts run.
 */
export default function Page() {
  const t = useTranslations('notFound');
  const locale = useLocale();
  return (
    <Shell here="/">
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment tall>
        <Lead>{t('text')}</Lead>
        <Lead>
          <a href={addressOf('/', locale)}>{t('back')}</a>
        </Lead>
      </Parchment>
    </Shell>
  );
}
