import {
  correctAge,
  giveSpace,
  dismissSteward,
  findMember,
  getProfile,
  giveRole,
  openMember,
  openRecovery,
  suspendMember,
} from '@rodnapamet/contracts';
import { wordsOfRecord } from '@rodnapamet/core/console/texts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { addressOf } from '../../../src/shell/places.ts';
import { allSettled } from '../../../src/shell/site-map.ts';
import { Team } from '../../../src/team/Team.tsx';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/ekip';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('team'))('title'));
}

/** The same page for everybody. The API gives what stands in it only to our team. */
export default function Page() {
  const t = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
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
        <Team
          paths={{
            profile: getProfile.path,
            find: findMember.path,
            open: openMember.path,
            recover: openRecovery.path,
            suspend: suspendMember.path,
            age: correctAge.path,
            space: giveSpace.path,
            role: giveRole.path,
            dismiss: dismissSteward.path,
            village: addressOf(allSettled('village'), language),
            record,
            reviews: addressOf('/ekip/pregled', language),
            reports: addressOf('/ekip/signali', language),
            deaths: addressOf('/ekip/pochinali', language),
            requests: addressOf('/ekip/iskaniya', language),
            recoveries: addressOf('/ekip/izgubeni-profili', language),
            consents: addressOf('/ekip/saglasiya', language),
            corrections: addressOf('/popravki', language),
            stewards: addressOf('/ekip/paziteli', language),
            missing: addressOf('/ekip/lipsvashti-mesta', language),
          }}
          home={addressOf('/', language)}
          language={language}
          texts={MESSAGES[language].team}
          words={wordsOfRecord(language)}
          birthday={{
            label: profile('about.birthday'),
            day: profile('about.day'),
            month: profile('about.month'),
            year: profile('about.year'),
          }}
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
          <a href={addressOf('/moyat-profil', language)}>{profile('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
