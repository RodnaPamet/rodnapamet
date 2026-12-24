import {
  approveRecovery,
  dropRecovery,
  finishRecovery,
  getProfile,
  listRecoveries,
  openMember,
} from '@rodnapamet/contracts';
import { wordsOfRecord } from '@rodnapamet/core/console/texts';
import { RECOVERY_DAYS } from '@rodnapamet/domain';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { Recoveries } from '../../../../src/team/Recoveries.tsx';

const HERE = '/ekip/izgubeni-profili';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('recoveries');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody. The API gives the lost accounts only to our team. */
export default function Page() {
  const t = useTranslations('recoveries');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const { failed, gone, tooMany, opening, opened, account, checks, close } =
    MESSAGES[language].team;
  const { purposes, roles, grounds, causes } = wordsOfRecord(language);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>
          {t.rich('about', { days: RECOVERY_DAYS, team: (words) => <a href={team}>{words}</a> })}
        </Lead>
        <Recoveries
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            list: listRecoveries.path,
            open: openMember.path,
            approve: approveRecovery.path,
            finish: finishRecovery.path,
            drop: dropRecovery.path,
            team,
          }}
          language={language}
          texts={MESSAGES[language].recoveries}
          team={{ failed, gone, tooMany, opening, opened, account, checks, close }}
          words={{ purposes, roles, grounds, causes }}
          missing={{
            loading: inTeam('loading'),
            notLoaded: inTeam('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            notTeam: inTeam('notTeam'),
          }}
        />
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
