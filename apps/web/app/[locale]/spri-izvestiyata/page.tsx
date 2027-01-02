import { stopNotifications } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { StopLetters } from '../../../src/notifications/StopLetters.tsx';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/spri-izvestiyata';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('notifications.stop'))('title'));
}

/** Where the last line of each letter with news leads. */
export default function Page() {
  const t = useTranslations('notifications.stop');
  const account = useTranslations('account');
  const own = addressOf('/moyat-profil/izvestiya', useLocale());
  const page = (words: ReactNode) => <a href={own}>{words}</a>;
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{account('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <StopLetters
          path={stopNotifications.path}
          texts={{
            title: t('title'),
            submit: t('submit'),
            sending: account('sending'),
            done: t.rich('done', { page }),
            noLink: account('noLink'),
            refused: {
              gone: t.rich('gone', { page }),
              tooMany: account('tooMany'),
              failed: account('failed', { email: OUR_EMAIL }),
            },
          }}
        >
          <Lead>{t('how')}</Lead>
        </StopLetters>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
