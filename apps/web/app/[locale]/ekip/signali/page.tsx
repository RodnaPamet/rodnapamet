import { answerReport, getProfile, listReports, openReport } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { itemPage } from '../../../../src/shell/site-map.ts';
import { Reports } from '../../../../src/team/Reports.tsx';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/ekip/signali';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('reportDesk'))('title'));
}

/** The same page for everybody. The API gives the reports only to whoever may answer them. */
export default function Page() {
  const t = useTranslations('reportDesk');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const record = addressOf('/ekip/zapis', language);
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
        <Reports
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            list: listReports.path,
            open: openReport.path,
            answer: answerReport.path,
            items: addressOf(itemPage(''), language),
            review: addressOf('/ekip/pregled', language),
          }}
          language={language}
          texts={MESSAGES[language].reportDesk}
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
