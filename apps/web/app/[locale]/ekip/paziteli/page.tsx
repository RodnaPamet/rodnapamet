import {
  decideStewardApplication,
  getProfile,
  listStewardApplications,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { allSettled } from '../../../../src/shell/site-map.ts';
import { Applications } from '../../../../src/stewards/Applications.tsx';

const HERE = '/ekip/paziteli';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('stewardDesk');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody. The API gives the applications only to whoever answers them. */
export default function Page() {
  const t = useTranslations('stewardDesk');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const record = addressOf('/ekip/zapis', language);
  const { corrections, stewardDesk } = MESSAGES[language];
  const { answers } = corrections;
  const { waiting } = stewardDesk;
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t.rich('about', { record: (words) => <a href={record}>{words}</a> })}</Lead>
        <Applications
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            waiting: listStewardApplications.path,
            decide: decideStewardApplication.path,
          }}
          pages={{
            team,
            town: addressOf(allSettled('town'), language),
            village: addressOf(allSettled('village'), language),
          }}
          texts={{
            ...waiting,
            accept: { ...answers, ...waiting.accept },
            decline: { ...answers, ...waiting.decline },
          }}
          missing={{
            loading: inTeam('loading'),
            notLoaded: inTeam('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            notTeam: inTeam('notTeam'),
          }}
          language={language}
        />
        <p>
          <a href={team}>{inTeam('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
