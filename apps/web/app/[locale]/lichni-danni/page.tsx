import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/lichni-danni';
const EMAIL = 'dom@rodnapamet.bg';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/**
 * Says what the site does now, and nothing about later. Whoever makes it keep or send anything new
 * changes this page in the same pull request.
 */
export default function Page() {
  const t = useTranslations('privacy');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('nothing')}</Lead>
        <Lead>{t('later')}</Lead>
        <Lead>{t('cookies')}</Lead>
        <Lead>{t('network')}</Lead>
        <Lead>{t('ideas')}</Lead>
      </Parchment>
      <Stripe tone="green">{t('rights.title')}</Stripe>
      <Parchment>
        <Lead>{t('rights.ask')}</Lead>
        <Lead>
          {t.rich('rights.complain', {
            link: (text) => <a href="https://www.cpdp.bg">{text}</a>,
          })}
        </Lead>
      </Parchment>
      <Stripe tone="green">{t('company.title')}</Stripe>
      <Parchment>
        <Lead>{t('company.name')}</Lead>
        <Lead>
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </Lead>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
