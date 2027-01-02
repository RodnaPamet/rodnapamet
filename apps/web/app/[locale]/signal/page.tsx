import { objectToAnswer, openReceipt } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Receipt } from '../../../src/reports/Receipt.tsx';
import { REPORTING } from '../../../src/reports/words.ts';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/signal';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('receipt'))('title'));
}

/** For whoever has reported something in the archive: the link is in their receipt. */
export default function Page() {
  const t = useTranslations('receipt');
  const locale = useLocale();
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Receipt
          to={openReceipt.path}
          objections={objectToAnswer.path}
          language={locale}
          texts={{
            loading: t('loading'),
            number: t('number'),
            sent: t('sent'),
            kind: t('kind'),
            kinds: REPORTING[locale].kinds,
            item: t('item'),
            hidden: t('hidden'),
            visible: t('visible'),
            waiting: t('waiting'),
            noLink: t('noLink'),
            gone: t('gone'),
            tooMany: t('tooMany'),
            failed: t('failed', { email: OUR_EMAIL }),
            again: t('again'),
          }}
        />
        <Lead>{t('how')}</Lead>
        <p>
          <a href={addressOf('/kak-pazim-arhiva', locale)}>{t('care')}</a>
        </p>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
