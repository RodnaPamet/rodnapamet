import { listConsents, takeBackConsent } from '@rodnapamet/contracts';
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { useListTexts } from '../../../../src/consents/list-texts.ts';
import { OwnConsents } from '../../../../src/consents/OwnConsents.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';

const HERE = '/moyat-profil/saglasiya';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consents.own');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('consents.own');
  const profile = useTranslations('profile');
  const account = useTranslations('account');
  const language = useLocale();
  const back = addressOf('/moyat-profil', language);
  const ways = addressOf('/moyat-profil/vhod', language);
  const { text, version } = textToAsk('news', language);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <OwnConsents
          paths={{ all: listConsents.path, one: takeBackConsent.path }}
          home={addressOf('/', language)}
          language={language}
          texts={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
          }}
          list={useListTexts()}
          news={{
            version,
            texts: {
              title: account('news.title'),
              text,
              submit: account('confirmNews.submit'),
              sending: account('sending'),
              done: t('done'),
              noEmail: t.rich('noEmail', { ways: (words) => <a href={ways}>{words}</a> }),
              failed: t.rich('failed', { profile: (words) => <a href={back}>{words}</a> }),
            },
          }}
        >
          <Lead>{t('about')}</Lead>
        </OwnConsents>
        <p>
          <a href={back}>{profile('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
