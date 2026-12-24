import {
  answerDataRequest,
  copyForHeirs,
  extendDataRequest,
  findMember,
  getProfile,
  listDataRequests,
  openDataRequest,
  reportDeath,
  REQUEST_LIMITS,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { Requests } from '../../../../src/team/Requests.tsx';

const HERE = '/ekip/iskaniya';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('requestDesk');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody. The API gives the requests only to whoever answers them. */
export default function Page() {
  const t = useTranslations('requestDesk');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const record = addressOf('/ekip/zapis', language);
  const { find, failed, gone, tooMany } = MESSAGES[language].team;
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
        <Requests
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            list: listDataRequests.path,
            open: openDataRequest.path,
            extend: extendDataRequest.path,
            answer: answerDataRequest.path,
            report: reportDeath.path,
            copy: copyForHeirs.path,
            find: findMember.path,
            team,
          }}
          language={language}
          limits={{ because: REQUEST_LIMITS.because, answer: REQUEST_LIMITS.answer }}
          texts={MESSAGES[language].requestDesk}
          search={{ find, failed, gone, tooMany }}
          missing={{
            loading: inTeam('loading'),
            notLoaded: inTeam('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            notTeam: inTeam('notTeam'),
          }}
        />
        <p>
          <a href={team}>{inTeam('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
