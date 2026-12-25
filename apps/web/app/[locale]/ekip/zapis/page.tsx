import { getProfile, listActs } from '@rodnapamet/contracts';
import { wordsOfRecord } from '@rodnapamet/core/console/texts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { allSettled } from '../../../../src/shell/site-map.ts';
import { Acts } from '../../../../src/team/Acts.tsx';

const HERE = '/ekip/zapis';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('team.record');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody. The API gives the record only to our team. */
export default function Page() {
  const t = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const { actions, purposes } = wordsOfRecord(language);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('record.title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t('record.about')}</Lead>
        <Acts
          paths={{
            profile: getProfile.path,
            acts: listActs.path,
            team,
            requests: addressOf('/ekip/iskaniya', language),
            village: addressOf(allSettled('village'), language),
          }}
          home={addressOf('/', language)}
          language={language}
          texts={MESSAGES[language].team.record}
          words={{ actions, purposes }}
          missing={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            notTeam: t('notTeam'),
          }}
        />
        <p>
          <a href={team}>{t('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
