import { findConsents, getProfile, takeBackForCaller } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { useListTexts } from '../../../../src/consents/list-texts.ts';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { Callers } from '../../../../src/team/Callers.tsx';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/ekip/saglasiya';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('callers'))('title'));
}

/** The same page for everybody. The API gives consents only to our team. */
export default function Page() {
  const t = useTranslations('callers');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const { failed, gone, tooMany } = MESSAGES[language].team;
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
        <p>{t('quiet')}</p>
        <Callers
          paths={{
            profile: getProfile.path,
            find: findConsents.path,
            takeBack: takeBackForCaller.path,
          }}
          home={addressOf('/', language)}
          language={language}
          texts={MESSAGES[language].callers}
          team={{ failed, gone, tooMany }}
          list={useListTexts()}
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
