import { confirmDataRequest } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { ConfirmRequest } from '../../../src/data-requests/ConfirmRequest.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/potvardi-iskane';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('dataRequest.confirm'))('title'));
}

/** For the letter to whoever has asked about personal data. After this the team gets the request. */
export default function Page() {
  const t = useTranslations('dataRequest.confirm');
  const account = useTranslations('account');
  const locale = useLocale();
  const again = addressOf('/lichni-danni/iskane', locale);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{account('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <ConfirmRequest
          to={confirmDataRequest.path}
          language={locale}
          texts={{
            title: t('title'),
            submit: t('submit'),
            sending: account('sending'),
            done: t('done', { number: '{number}', day: '{day}' }),
            noLink: account('noLink'),
            refused: {
              gone: t.rich('gone', { again: (text) => <a href={again}>{text}</a> }),
              tooMany: account('tooMany'),
              failed: account('failed', { email: OUR_EMAIL }),
            },
          }}
        >
          <Lead>{t('how')}</Lead>
        </ConfirmRequest>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
