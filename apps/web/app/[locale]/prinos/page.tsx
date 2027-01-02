import {
  announceFile,
  askForAddresses,
  beginItem,
  fileHasArrived,
  getProfile,
  listOwnItems,
  listTakedowns,
  openPlacePage,
  removeItem,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Bring } from '../../../src/contribute/Bring.tsx';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { itemPage } from '../../../src/shell/site-map.ts';

const HERE = '/prinos';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('contribute');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

export default function Page() {
  const t = useTranslations('contribute');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { choose, items, toPlace } = MESSAGES[language].contribute;
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t('about')}</Lead>
        <p>
          {t.rich('rules', {
            privacy: (words) => <a href={addressOf('/lichni-danni/prinos', language)}>{words}</a>,
          })}
        </p>
        <Bring
          paths={{
            ...{ profile: getProfile.path, place: openPlacePage.path },
            ...{ list: listOwnItems.path, takedowns: listTakedowns.path },
            ...{ begin: beginItem.path, remove: removeItem.path },
            paths: {
              ...{ announce: announceFile.path, addresses: askForAddresses.path },
              arrival: fileHasArrived.path,
            },
          }}
          pages={{
            home: addressOf('/', language),
            tell: addressOf('/prinos/zapis', language),
            interview: addressOf('/prinos/interviu', language),
            records: addressOf('/moyat-profil/zapisi', language),
            shown: addressOf(itemPage(''), language),
          }}
          texts={{ choose, items, toPlace }}
          guide={t.rich('guide', {
            way: (words) => <a href={addressOf('/prinos/interviu', language)}>{words}</a>,
          })}
          missing={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: t('notYou'),
            signIn: profile('signIn'),
          }}
          language={language}
        />
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
